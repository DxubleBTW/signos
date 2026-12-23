import { useEffect, useRef } from 'react'
import { bend, DOWN, drawSolid, mix, OPEN, POINTER, UP, type Hand } from '../lib/hand'
import { createPit, type Ball, type Box, type Circle, type Pit } from '../lib/pit'

/** `no` shakes the hand from side to side: SignOS did not get it. */
export type HandPose = 'rest' | 'open' | 'drum' | 'up' | 'down' | 'no'

const FOLDS: Record<'rest' | 'open', number[]> = { rest: [0.12, 0.34, 0.3, 0.36, 0.44], open: [0, 0, 0, 0, 0] }
const STEP_MS = 230
const POP_MS = 340
/** How many balls fit: about one for every 90 x 60 pixels. */
const count = ({ clientWidth: w, clientHeight: h }: HTMLElement) => Math.max(14, Math.min(44, Math.round((w * h) / 5400)))

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Three flat tones: the text color, and two steps between the hand and the ground it stands on. */
export const tones = (ink: string, hand: string, ground: string) => [ink, `color-mix(in srgb, ${hand} 46%, ${ground})`, `color-mix(in srgb, ${hand} 18%, ${ground})`]

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
  ctx.fill()
}

/** Matches a canvas to its size on screen and clears it. */
export function fresh(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): { w: number; h: number } {
  const { clientWidth: w, clientHeight: h } = canvas
  const dpr = devicePixelRatio
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { w, h }
}

function target(pose: HandPose, now: number, quiet: boolean): Hand {
  if (pose === 'up') return UP
  if (pose === 'down') return DOWN
  if (pose === 'drum' && !quiet) return bend(OPEN, [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.sin(now / STEP_MS - i * 0.75)) * 0.7))
  return bend(OPEN, FOLDS[pose === 'rest' ? 'rest' : 'open'])
}

/** The hand stands beside the text when there is room there, and above it when there is not. */
function room(w: number, h: number, text: Box | undefined): Box {
  if (!text) return { x: 0, y: 0, w, h }
  const beside = w - text.x - text.w
  return beside > w * 0.34 ? { x: w - beside, y: 0, w: beside, h } : { x: 0, y: 0, w, h: text.y }
}

/**
 * The hand from the icon, alive, in a pit of balls. Its fingers lean toward the mouse. The mouse and the fingers push the balls,
 * a click pops one, and moving the window shakes them. It only draws while something moves.
 * Text next to it is marked `data-solid`, so the balls land on it and never cover it.
 */
export function HandMark({ pose }: { pose: HandPose }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wanted = useRef(pose)
  const changed = useRef<(pose: HandPose) => void>(() => undefined)

  useEffect(() => {
    if (wanted.current === pose) return
    wanted.current = pose
    changed.current(pose)
  }, [pose])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const pit: Pit = createPit(count(canvas))
    const mouse = { x: 0, y: 0 }
    const look = { x: 0, y: 0 }
    /** Where the mouse is in the picture, or null when it is not over it. */
    let finger: Circle | null = null
    let pops: { ball: Ball; at: number }[] = []
    let hand: Hand = bend(OPEN, FOLDS.rest)
    /** How far the hand is squashed, on a spring. */
    const squash = { at: 0, speed: 0 }
    let poseAt = performance.now()
    let settled = false
    let frame = 0
    let last = 0

    const draw = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const quiet = calm()
      const goal = target(wanted.current, now, quiet)
      const ease = quiet ? 1 : 1 - Math.exp(-dt / 0.07)
      look.x += (mouse.x - look.x) * ease
      look.y += (mouse.y - look.y) * ease
      hand = mix(hand, goal, ease)
      const moved = Math.max(...hand.map((p, i) => Math.hypot(p.x - goal[i]!.x, p.y - goal[i]!.y)), Math.hypot(mouse.x - look.x, mouse.y - look.y))
      if (quiet) squash.at = squash.speed = 0
      squash.speed += (-squash.at * 420 - squash.speed * 13) * dt
      squash.at += squash.speed * dt

      const { w, h } = fresh(canvas, ctx)
      if (!w || !h) return void (frame = 0)
      const style = getComputedStyle(canvas)
      const [pale, ground] = [style.color, style.backgroundColor]
      const paint = tones(style.getPropertyValue('--ball'), pale, ground)

      const box = canvas.getBoundingClientRect()
      const solids = [...canvas.parentElement!.querySelectorAll('[data-solid]')].map((el) => {
        const r = el.getBoundingClientRect()
        return { x: r.left - box.left - 10, y: r.top - box.top - 8, w: r.width + 20, h: h }
      })
      const place = room(w, h, solids[0])
      const size = Math.min(place.h * 0.335, place.w * 0.4, 150)
      const cx = place.x + place.w / 2 + size * 0.1
      const cy = place.y + place.h / 2 + size * 1.07
      const age = now - poseAt
      const sway = wanted.current === 'no' && !quiet && age < 1100 ? Math.sin(age / 75) * 0.55 * (1 - age / 1100) : 0
      const [wide, tall] = [1 + squash.at * 0.6, 1 - squash.at]
      // Fingers lean, the wrist stays.
      const drawn = hand.map((p) => ({
        x: cx + (p.x * wide - (look.x * 0.14 + sway) * p.y) * size,
        y: cy + p.y * (1 + look.y * -0.04) * tall * size
      }))
      const palm = [0, 5, 17].reduce((c, i) => ({ x: c.x + drawn[i]!.x / 3, y: c.y + drawn[i]!.y / 3 }), { x: 0, y: 0 })

      const bodies: Circle[] = [...drawn.map((p) => ({ ...p, r: size * 0.17 })), { ...palm, r: size * 0.5 }, ...(finger && !quiet ? [finger] : [])]
      const world = { w, h, bodies, solids }
      if (!settled || quiet) {
        // The first picture already has the balls where they lie.
        for (let t = 0; t < (quiet ? 6 : 0); t += 1 / 30) pit.step(1 / 30, world)
        settled = true
      }
      if (!quiet) pit.step(dt, world)

      for (const b of pit.balls) {
        ctx.fillStyle = paint[b.tone]!
        // Fast balls stretch a little.
        const fast = Math.min(0.28, Math.hypot(b.vx, b.vy) / 3200)
        ctx.save()
        ctx.translate(b.x, b.y)
        ctx.rotate(Math.atan2(b.vy, b.vx))
        ctx.scale(1 + fast, 1 - fast)
        circle(ctx, 0, 0, b.r)
        ctx.restore()
      }
      drawSolid(ctx, drawn, size, pale)

      ctx.save()
      ctx.translate(palm.x - size * 0.02 + look.x * size * 0.1, palm.y - size * 0.1 + look.y * size * 0.1)
      ctx.rotate(look.x * 0.5)
      ctx.fillStyle = ground
      ctx.beginPath()
      POINTER.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo']((p.x - 0.26) * size * 0.78, (p.y - 0.42) * size * 0.78))
      ctx.fill()
      ctx.restore()

      pops = pops.filter((p) => now - p.at < POP_MS)
      for (const { ball, at } of pops) {
        const t = (now - at) / POP_MS
        ctx.fillStyle = pale
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.3
          const far = ball.r * (0.7 + 1.5 * (1 - (1 - t) ** 3))
          circle(ctx, ball.x + Math.cos(a) * far, ball.y + Math.sin(a) * far, ball.r * 0.24 * (1 - t))
        }
      }

      const busy =
        !quiet && (!pit.resting() || moved > 0.002 || pops.length > 0 || wanted.current === 'drum' || sway !== 0 || Math.abs(squash.speed) + Math.abs(squash.at) > 0.01)
      frame = busy ? requestAnimationFrame(draw) : 0
    }
    const start = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(draw)
    }
    changed.current = (next) => {
      poseAt = performance.now()
      squash.speed += 5
      if (next === 'up') pit.shove(0, -820)
      if (next === 'open') pit.shove(0, -260)
      pit.wake()
      start()
    }

    const at = (e: MouseEvent) => {
      const box = canvas.getBoundingClientRect()
      return { x: e.clientX - box.left, y: e.clientY - box.top, w: box.width, h: box.height }
    }
    const onMove = (e: MouseEvent) => {
      if (calm()) return
      const { x, y, w, h } = at(e)
      mouse.x = Math.max(-1, Math.min(1, (x - w / 2) / (w / 2)))
      mouse.y = Math.max(-1, Math.min(1, (y - h / 2) / (h / 2)))
      finger = x > 0 && y > 0 && x < w && y < h ? { x, y, r: 20 } : null
      pit.wake()
      start()
    }
    const onLeave = () => {
      mouse.x = mouse.y = 0
      finger = null
      start()
    }
    const onPress = (e: MouseEvent) => {
      if (calm()) return
      const { x, y } = at(e)
      const ball = pit.pop(x, y) ?? pit.pop(x + 14, y) ?? pit.pop(x - 14, y) ?? pit.pop(x, y + 14)
      if (ball) pops.push({ ball, at: performance.now() })
      else {
        // A high five.
        squash.speed += 7
        pit.shove(0, -420)
      }
      start()
    }
    addEventListener('mousemove', onMove)
    document.documentElement.addEventListener('mouseleave', onLeave)
    canvas.addEventListener('pointerdown', onPress)

    // Moving the window shakes the balls.
    let [wx, wy] = [screenX, screenY]
    const shake = setInterval(() => {
      const [dx, dy] = [screenX - wx, screenY - wy]
      ;[wx, wy] = [screenX, screenY]
      if ((!dx && !dy) || calm()) return
      const clamp = (v: number) => Math.max(-700, Math.min(700, v * -7))
      pit.shove(clamp(dx), clamp(dy) - 60)
      start()
    }, 80)

    const size = new ResizeObserver(() => {
      pit.wake()
      start()
    })
    size.observe(canvas)
    const theme = new MutationObserver(start)
    theme.observe(document.documentElement, { attributes: true })
    start()
    return () => {
      cancelAnimationFrame(frame)
      frame = 0
      clearInterval(shake)
      removeEventListener('mousemove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      canvas.removeEventListener('pointerdown', onPress)
      size.disconnect()
      theme.disconnect()
    }
  }, [])

  return <canvas ref={ref} className="hand-mark" aria-hidden="true" />
}
