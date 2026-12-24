import { Button } from '@astryxdesign/core/Button'
import { useEffect, useRef } from 'react'
import { DOWNLOAD_URL } from '../links'
import { useMotion } from '../motion'
import { clamp, ease, mix, onFrame, spring, type Spring } from '../thread/frame'
import { color, drawHand, drawLine, FRAMES, handAt, POINTING, sharpen, TIP, TIP_PATH } from '../thread/hand'
import { findLoop, trace, type Point } from '../thread/shape'
import { Scene, useSeen, world, Words } from '../thread/World'
import { keep } from '../thread/yours'

/** The first screen. A hand signs by itself, comes to your mouse, and draws what you draw. A loop opens the page. */

/** Seconds without a move until the hand goes back to signing. */
const PATIENCE = 2.2
const TAIL = 64

export function Top() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const start = useRef<() => void>(() => undefined)
  const seen = useSeen(canvas)
  const motion = useMotion()

  useEffect(() => {
    const paper = canvas.current!
    const area = paper.parentElement!
    const ctx = paper.getContext('2d')!
    let { w, h } = sharpen(paper, undefined, undefined, 1.5)
    const words = area.querySelector<HTMLElement>('.top-text')!
    /** On phones: the height between the header and the words. */
    let room = words.offsetTop - 64
    /** Where the clip's hand signs. The words keep the lower left, and on phones everything under the hand. */
    const box = () => {
      if (w > 760) return { x: w * 0.4, y: h * 0.06, s: Math.min(w * 0.72, h * 1.15) }
      // The fingertip goes from 0.21 to 0.64 of the picture, and the hand hangs about two hand lengths under it.
      const s = clamp((room - size() * 2.1) / 0.43, 60, w * 1.25)
      const spare = Math.max(0, room - size() * 2.1 - s * 0.43)
      return { x: w * 0.42 - s * 0.43, y: 64 + size() * 0.3 + spare * 0.4 - s * 0.21, s }
    }
    const place = (p: Point): Point => ({ x: box().x + p.x * box().s, y: box().y + p.y * box().s })
    const size = () => (w > 760 ? clamp(Math.min(w, h * 1.5) * 0.15, 62, 230) : clamp(room * 0.3, 34, 66))
    const signing = (frame: number) => {
      const hand = handAt('right', frame)!
      const tip = place(TIP_PATH[Math.min(FRAMES - 1, Math.round(frame))]!)
      const k = size() / Math.hypot(hand[9]!.x - hand[0]!.x, hand[9]!.y - hand[0]!.y)
      return hand.map((p) => ({ x: tip.x + (p.x - hand[TIP]!.x) * k, y: tip.y + (p.y - hand[TIP]!.y) * k }))
    }

    let clock = 0
    /** 0 while the hand signs by itself, 1 while it is with the visitor. */
    const with_: Spring = { at: 0, speed: 0 }
    const tip: Point = { ...signing(0)[TIP]! }
    let mouse: Point | null = null
    let quiet = PATIENCE
    let pressed = false
    let line: Point[] = []
    let drawn: Point[] = []
    let opening: { x: number; y: number; r: number; t: number } | null = null
    const lean: Spring = { at: 0, speed: 0 }

    const draw = (dt: number) => {
      quiet += dt
      clock = (clock + dt * 20 * 0.8) % (FRAMES + 16)
      const frame = Math.min(FRAMES - 1, clock)
      const own = signing(frame)
      const near = quiet < PATIENCE && mouse
      spring(with_, near ? 1 : 0, 60, 1, dt)
      const goal = near ? mouse! : own[TIP]!
      const time = near ? 0.055 : 0.12
      const was = { ...tip }
      tip.x = ease(tip.x, goal.x, time, dt)
      tip.y = ease(tip.y, goal.y, time, dt)
      spring(lean, clamp((tip.x - was.x) / Math.max(dt, 0.001) / 2600, -0.5, 0.5), 90, 0.4, dt)
      const k = size()
      const [c, s] = [Math.cos(lean.at), Math.sin(lean.at)]
      const m = clamp(with_.at)
      const at = own.map((p, i) => {
        const q = { x: mix(p.x - own[TIP]!.x, POINTING[i]!.x * k, m), y: mix(p.y - own[TIP]!.y, POINTING[i]!.y * k, m) }
        return { x: tip.x + q.x * c - q.y * s, y: tip.y + q.x * s + q.y * c }
      })
      line.push({ ...tip })
      if (line.length > TAIL) line.shift()

      ctx.clearRect(0, 0, w, h)
      const wide = clamp(w * 0.062, 30, 104)
      if (line.length > 4) {
        ctx.strokeStyle = color('blue-deep')
        ctx.lineWidth = wide
        ctx.lineCap = ctx.lineJoin = 'round'
        ctx.beginPath()
        trace(ctx, line.slice(0, -2))
        ctx.stroke()
      }
      if (opening) {
        opening.t += dt
        const t = clamp(opening.t / 0.55)
        ctx.fillStyle = color('ground')
        ctx.beginPath()
        ctx.arc(opening.x, opening.y, opening.r * (0.4 + 0.75 * (1 - (1 - t) ** 3)) + Math.max(0, opening.t - 0.28) * w * 2.2, 0, 7)
        ctx.fill()
        if (opening.t > 1.5) opening = null
      }
      const orange = clamp(w * 0.0085, 7, 13)
      drawLine(ctx, () => (ctx.beginPath(), trace(ctx, line.slice(-40))), orange, color('trace'), color('on-blue'))
      drawHand(ctx, at, { fill: color('on-blue'), edge: color('blue'), dots: color('trace'), thick: k * 0.3 })
    }

    const open = (x: number, y: number, r: number) => {
      if (opening) return
      opening = { x, y, r, t: 0 }
      drawn = []
      setTimeout(() => world.goTo('sign'), motion ? 330 : 0)
    }
    start.current = () => {
      // The button draws the loop by itself, around the hand.
      if (motion) open(tip.x, tip.y, size())
      else world.goTo('sign')
    }
    const spot = (e: PointerEvent): Point => {
      // The camera may have moved or scaled the scene.
      const r = paper.getBoundingClientRect()
      return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h }
    }
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch' && !pressed) return
      const p = spot(e)
      if (quiet >= PATIENCE) drawn = []
      mouse = p
      quiet = 0
      const last = drawn.at(-1)
      if (last && Math.hypot(last.x - p.x, last.y - p.y) < 5) return
      drawn.push(p)
      if (drawn.length > 160) drawn.shift()
      const loop = findLoop(drawn, !pressed)
      if (!loop) return
      keep(drawn)
      open(loop.x, loop.y, loop.r)
    }
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest('a, button')) return
      pressed = true
      drawn = [spot(e)]
      mouse = drawn[0]!
      quiet = 0
    }
    const up = () => (pressed = false)
    const measure = () => {
      ;({ w, h } = sharpen(paper, undefined, undefined, 1.5))
      room = words.offsetTop - 64
      if (!motion) still()
    }
    const still = () => {
      line = TIP_PATH.slice(6, 31).map(place)
      Object.assign(tip, place(TIP_PATH[30]!))
      mouse = { ...tip }
      quiet = 0
      with_.at = 1
      draw(0)
    }
    const watch = new ResizeObserver(measure)
    watch.observe(paper)
    if (!motion) {
      still()
      return () => watch.disconnect()
    }
    if (!seen) return () => watch.disconnect()
    const end = onFrame((_, dt) => draw(dt))
    area.addEventListener('pointermove', move)
    area.addEventListener('pointerdown', down)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      end()
      watch.disconnect()
      area.removeEventListener('pointermove', move)
      area.removeEventListener('pointerdown', down)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [seen, motion])

  return (
    <Scene id="top" blue title="top-title">
      <div className="draw">
        <canvas ref={canvas} className="fill" role="img" aria-label="A drawn hand signs “close notepad”. An orange line follows its fingertip. The movement comes from a synthetic avatar clip." />
        <div className="top-text">
          <h1 id="top-title" className="huge">
            <Words>Use your computer in your own language</Words>
          </h1>
          <div className="top-ways">
            <p className="hint">Draw a loop, or</p>
            <span className="invert">
              <Button size="lg" label="Start" onClick={() => start.current()} />
            </span>
            <a className="quiet-link" href={DOWNLOAD_URL}>
              Download
            </a>
          </div>
        </div>
      </div>
    </Scene>
  )
}

