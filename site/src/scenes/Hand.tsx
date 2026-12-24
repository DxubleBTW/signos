import { Button } from '@astryxdesign/core/Button'
import { useEffect, useRef, useState } from 'react'
import { useMotion } from '../motion'
import { clamp, ease, mix, onFrame, spring, type Spring } from '../thread/frame'
import { color, drawHand, drawLine, FRAMES, handAt, POINTING, sharpen, TIP } from '../thread/hand'
import { footAt } from '../thread/plan'
import { crossings, type Point } from '../thread/shape'
import { Scene, useSeen, Words } from '../thread/World'

/** The orange line opens into the 21 points the tracker finds. The hand holds the end of the ribbon. It comes to the mouse, or it becomes your own hand. */

type CameraState = 'off' | 'loading' | 'on' | 'refused' | 'failed'
const NODES = 54
/** Ways a hand can stand while nobody moves it: shapes from the clip. */
const shape = (t: number): Point[] => {
  const i = ((t * 7) % (FRAMES * 2 - 2)) | 0
  const h = handAt('right', i < FRAMES ? i : FRAMES * 2 - 2 - i)!
  const size = Math.hypot(h[9]!.x - h[0]!.x, h[9]!.y - h[0]!.y)
  return h.map((p) => ({ x: (p.x - h[TIP]!.x) / size, y: (p.y - h[TIP]!.y) / size }))
}

export function Hand() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const seen = useSeen(canvas, 0.12)
  const motion = useMotion()
  const [state, setState] = useState<CameraState>('off')
  const [found, setFound] = useState(false)
  /** The visitor's hand, mirrored, 21 points from 0 to 1. */
  const own = useRef<{ hand: Point[] | null; at: number }>({ hand: null, at: 0 })
  const close = useRef<(() => void) | null>(null)
  const nudge = useRef<Point | null>(null)

  const stop = () => {
    close.current?.()
    close.current = null
    own.current.hand = null
    setFound(false)
    setState('off')
  }
  const start = async () => {
    let open = true
    let media: MediaStream | null = null
    let unwatch: (() => void) | null = null
    close.current = () => {
      open = false
      unwatch?.()
      media?.getTracks().forEach((t) => t.stop())
    }
    setState('loading')
    try {
      media = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
    } catch {
      if (open) setState('refused')
      return
    }
    if (!open) return media.getTracks().forEach((t) => t.stop())
    try {
      // Loaded only now: the tracker and its model are about 22 MB.
      const { loadHands, watchHands } = await import('@realtime/hands')
      await loadHands()
      if (!open) return
      unwatch = watchHands(media, ({ hands }) => {
        const h = hands[0]
        if (h) own.current = { hand: h.map((p) => ({ x: 1 - p.x, y: p.y })), at: performance.now() }
        setFound(Boolean(h))
      })
      setState('on')
    } catch {
      close.current?.()
      setState('failed')
    }
  }
  useEffect(() => () => close.current?.(), [])
  // The camera is off when nobody looks at this part.
  useEffect(() => {
    if (seen || state !== 'on') return
    const t = setTimeout(stop, 1500)
    return () => clearTimeout(t)
  }, [seen, state])

  useEffect(() => {
    if (!seen) return
    const paper = canvas.current!
    const area = paper.parentElement!
    const palm = area.querySelector<HTMLElement>('[data-anchor=palm]')!
    const ctx = paper.getContext('2d')!
    let { w, h } = sharpen(paper, undefined, undefined, 1.5)
    let clock = 0
    let mouse: Point | null = null
    let quiet = 99
    const open: Spring = { at: motion ? 0 : 1, speed: 0 }
    const near: Spring = { at: 0, speed: 0 }
    const home = (): Point => ({ x: w * (w > 760 ? 0.62 : 0.54), y: h * (w > 760 ? 0.44 : 0.35) })
    const hand: Point[] = Array.from({ length: 21 }, home)
    let rope: Point[] = []
    let was: Point[] = []
    const size = () => clamp(w > 760 ? Math.min(w * 0.13, h * 0.19) : Math.min(w * 0.24, h * 0.135), 56, 190)

    const goal = (): { at: Point[]; time: number } => {
      const mine = own.current
      if (mine.hand && performance.now() - mine.at < 500) {
        // The picture is wider than it is tall. It fills the scene's height.
        const s = Math.min(h * 1.1, w)
        return { at: mine.hand.map((p) => ({ x: w * (w > 760 ? 0.6 : 0.5) + (p.x - 0.5) * s * 1.33, y: h / 2 + (p.y - 0.5) * s })), time: 0.05 }
      }
      const k = size()
      const m = clamp(near.at)
      const rest = shape(motion ? clock : 4)
      const { x, y } = home()
      const idle = { x: x + Math.sin(clock * 0.9) * w * 0.05, y: y - k * 0.6 + Math.sin(clock * 1.35) * h * 0.05 }
      const to = quiet < 3 && mouse ? mouse : idle
      return { at: POINTING.map((p, i) => ({ x: to.x + mix(rest[i]!.x, p.x, m) * k, y: to.y + mix(rest[i]!.y, p.y, m) * k })), time: m > 0.5 ? 0.05 : 0.11 }
    }
    const pull = (dt: number) => {
      const foot = { x: w * footAt(w), y: h + 4 }
      if (rope.length !== NODES) {
        rope = Array.from({ length: NODES }, (_, i) => {
          const t = i / (NODES - 1)
          return { x: mix(foot.x, hand[TIP]!.x, t) + Math.sin(t * Math.PI * 2) * Math.min(w, h) * 0.22, y: mix(foot.y, hand[TIP]!.y, t) }
        })
        was = rope.map((p) => ({ ...p }))
      }
      const far = Math.hypot(hand[TIP]!.x - foot.x, hand[TIP]!.y - foot.y)
      const piece = Math.max(far * 1.04, Math.min(w, h) * 0.98) / (NODES - 1)
      const keep = Math.pow(0.12, dt)
      rope.forEach((p, i) => {
        const v = { x: (p.x - was[i]!.x) * keep, y: (p.y - was[i]!.y) * keep }
        was[i] = { ...p }
        p.x += v.x + Math.sin(clock * 1.1 + i * 0.2) * 14 * dt
        p.y += v.y
      })
      for (let round = 0; round < 14; round++) {
        // It leaves the lower edge straight up, where the last scene's blue begins.
        Object.assign(rope[0]!, foot)
        for (let i = 1; i < 14; i++) rope[i]!.x += (foot.x - rope[i]!.x) * (1 - i / 14) ** 2 * 0.5
        Object.assign(rope[NODES - 1]!, hand[TIP])
        for (let i = 1; i < NODES; i++) {
          const [a, b] = [rope[i - 1]!, rope[i]!]
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1
          const k = ((d - piece) / d) * 0.5
          a.x += (b.x - a.x) * k
          a.y += (b.y - a.y) * k
          b.x -= (b.x - a.x) * k
          b.y -= (b.y - a.y) * k
        }
        // A ribbon does not fold sharply.
        for (const [reach, much] of [[1, 0.3], [4, 0.06]] as const)
          for (let i = reach; i < NODES - reach; i++) {
            const [a, b, c] = [rope[i - reach]!, rope[i]!, rope[i + reach]!]
            b.x += ((a.x + c.x) / 2 - b.x) * much
            b.y += ((a.y + c.y) / 2 - b.y) * much
          }
      }
      Object.assign(rope[0]!, foot)
      Object.assign(rope[NODES - 1]!, hand[TIP])
    }

    const draw = (dt: number) => {
      clock += dt
      quiet += dt
      spring(open, 1, 34, 0.62, dt)
      spring(near, quiet < 3 && mouse ? 1 : 0, 50, 1, dt)
      const { at, time } = goal()
      hand.forEach((p, i) => {
        // Outer points come later, so the line opens like a fan.
        const t = time + (i % 4) * 0.012
        const o = clamp(open.at * 1.25 - (i % 5) * 0.06, 0, 1.15)
        const line = home()
        p.x = ease(p.x, mix(line.x, at[i]!.x, o), t, dt)
        p.y = ease(p.y, mix(line.y - (i - 10) * 9, at[i]!.y, o), t, dt)
      })
      pull(Math.min(dt, 0.033))

      ctx.clearRect(0, 0, w, h)
      const wide = clamp(w * 0.062, 30, 104)
      const width = rope.map((_, i) => mix(wide, wide * 0.42, (i / (NODES - 1)) ** 2))
      const fill = (a: number, b: number, more: number, paint: string) => {
        // Round pieces, because a loose ribbon can bend sharper than it is wide.
        ctx.strokeStyle = color(paint)
        ctx.lineCap = more ? 'butt' : 'round'
        for (let i = Math.max(1, a); i < Math.min(NODES, b); i++) {
          ctx.lineWidth = width[i]! + more
          ctx.beginPath()
          ctx.moveTo(rope[i - 1]!.x, rope[i - 1]!.y)
          ctx.lineTo(rope[i]!.x, rope[i]!.y)
          ctx.stroke()
        }
      }
      fill(0, NODES, 0, 'blue')
      // Where the ribbon lies over itself, the upper part gets a gap on both sides.
      for (const { over } of crossings(rope)) {
        fill(over - 2, over + 4, 14, 'ground')
        fill(over - 3, over + 5, 0, 'blue')
      }
      const span = Math.hypot(hand[9]!.x - hand[0]!.x, hand[9]!.y - hand[0]!.y)
      // The hand line comes in from above and ends at the wrist.
      const [top, wrist] = [{ x: palm.offsetLeft, y: -6 }, hand[0]!]
      const low = Math.max(60, (wrist.y - top.y) * 0.55)
      drawLine(ctx, () => (ctx.beginPath(), ctx.moveTo(top.x, top.y), ctx.bezierCurveTo(top.x, top.y + low, wrist.x, wrist.y - low, wrist.x, wrist.y)), clamp(w * 0.0075, 6, 11), color('trace'), null)
      drawHand(ctx, hand, { fill: color('ink'), edge: color('ground'), dots: color('trace'), thick: clamp(span * 0.3, 8, 70) })
    }

    const move = (e: PointerEvent) => {
      const r = paper.getBoundingClientRect()
      mouse = { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h }
      quiet = 0
    }
    const settle = () => {
      ;({ w, h } = sharpen(paper, undefined, undefined, 1.5))
      if (motion) return
      rope = []
      hand.forEach((p, i) => Object.assign(p, goal().at[i]))
      for (let i = 0; i < 60; i++) pull(0.016)
      draw(0)
    }
    nudge.current = null
    const watch = new ResizeObserver(settle)
    watch.observe(paper)
    settle()
    area.addEventListener('pointermove', move)
    area.addEventListener('pointerdown', move)
    const end = motion || state === 'on' ? onFrame((_, dt) => {
      const n = nudge.current
      if (n) {
        mouse = { x: clamp((quiet < 3 && mouse ? mouse.x : hand[TIP]!.x) + n.x * w * 0.08, w * 0.08, w * 0.94), y: clamp((quiet < 3 && mouse ? mouse.y : hand[TIP]!.y) + n.y * h * 0.1, h * 0.14, h * 0.8) }
        quiet = 0
        nudge.current = null
      }
      draw(dt)
    }) : () => undefined
    return () => {
      end()
      watch.disconnect()
      area.removeEventListener('pointermove', move)
      area.removeEventListener('pointerdown', move)
    }
  }, [seen, motion, state])

  const note =
    state === 'refused'
      ? 'The browser did not open a camera. Allow it in the address bar, then try again.'
      : state === 'failed'
        ? 'The hand tracker did not load. Try again.'
        : state === 'loading'
          ? 'Loading the 22\u00a0MB hand tracker.'
          : state === 'on'
            ? found
              ? 'That is your hand.'
              : 'Show one hand.'
            : 'Stays in this browser. Does not read signs.'
  return (
    <Scene id="hand" title="hand-title">
      <div className="play">
        <canvas
          ref={canvas}
          className="fill"
          role="img"
          aria-label="A hand made of 21 orange points holds the end of a blue ribbon. It follows the mouse, the arrow keys, or your own hand."
          tabIndex={0}
          onKeyDown={(e) => {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
            if (!d || !motion) return
            e.preventDefault()
            nudge.current = { x: d[0]!, y: d[1]! }
          }}
        />
        <div className="palm" data-anchor="palm" />
        <div className="hand-text">
          <h2 id="hand-title" className="huge">
            <Words>Your turn.</Words>
          </h2>
          <Button size="lg" variant={state === 'on' ? 'secondary' : 'primary'} label={state === 'on' ? 'Turn it off' : 'Use my camera'} isLoading={state === 'loading'} onClick={() => (state === 'on' ? stop() : void start())} />
          <p className="hint" role="status">
            {note}
          </p>
        </div>
      </div>
    </Scene>
  )
}
