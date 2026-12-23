import { useEffect, useRef } from 'react'
import { bend, DOWN, drawSolid, mix, OPEN, POINTER, UP, type Hand } from '../lib/hand'

export type HandPose = 'rest' | 'open' | 'drum' | 'up' | 'down'

const FOLDS: Record<'rest' | 'open', number[]> = { rest: [0.12, 0.34, 0.3, 0.36, 0.44], open: [0, 0, 0, 0, 0] }
const STEP_MS = 230

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function target(pose: HandPose, now: number, quiet: boolean): Hand {
  if (pose === 'up') return UP
  if (pose === 'down') return DOWN
  if (pose === 'drum' && !quiet) return bend(OPEN, [0, 1, 2, 3, 4].map((i) => Math.max(0, Math.sin(now / STEP_MS - i * 0.75)) * 0.7))
  return bend(OPEN, FOLDS[pose === 'rest' ? 'rest' : 'open'])
}

/**
 * The hand from the icon, alive. Its fingers lean toward the mouse and the pointer in its palm turns to it.
 * It only draws while something changes. `onColor` is the hand, `color` the ground it stands on.
 */
export function HandMark({ pose }: { pose: HandPose }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const wanted = useRef(pose)
  const wake = useRef<() => void>(() => undefined)

  useEffect(() => {
    wanted.current = pose
    wake.current()
  }, [pose])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const mouse = { x: 0, y: 0 }
    const look = { x: 0, y: 0 }
    let hand: Hand = bend(OPEN, FOLDS.rest)
    let frame = 0
    let last = 0

    function draw(now: number): void {
      const dt = Math.min(50, now - last)
      last = now
      const quiet = calm()
      const goal = target(wanted.current, now, quiet)
      const ease = quiet ? 1 : 1 - Math.exp(-dt / 70)
      look.x += (mouse.x - look.x) * ease
      look.y += (mouse.y - look.y) * ease
      const next = mix(hand, goal, ease)
      const moved = Math.max(...next.map((p, i) => Math.hypot(p.x - goal[i]!.x, p.y - goal[i]!.y)), Math.hypot(mouse.x - look.x, mouse.y - look.y))
      hand = next

      const { clientWidth: w, clientHeight: h } = canvas
      const dpr = devicePixelRatio
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr)
        canvas.height = Math.round(h * dpr)
      }
      const style = getComputedStyle(canvas)
      const size = Math.min(h * 0.335, w * 0.36)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      ctx.translate(w / 2 + size * 0.1, h / 2 + size * 1.07)
      // Fingers lean, the wrist stays.
      const drawn = hand.map((p) => ({ x: (p.x - look.x * p.y * 0.14) * size, y: p.y * (1 + look.y * -0.04) * size }))
      drawSolid(ctx, drawn, size, style.color)

      const palm = [0, 5, 17].reduce((c, i) => ({ x: c.x + drawn[i]!.x / 3, y: c.y + drawn[i]!.y / 3 }), { x: 0, y: 0 })
      ctx.translate(palm.x - size * 0.02 + look.x * size * 0.1, palm.y - size * 0.1 + look.y * size * 0.1)
      ctx.rotate(look.x * 0.5)
      ctx.fillStyle = style.backgroundColor
      ctx.beginPath()
      POINTER.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo']((p.x - 0.26) * size * 0.78, (p.y - 0.42) * size * 0.78))
      ctx.fill()

      frame = moved > 0.002 || (wanted.current === 'drum' && !quiet) ? requestAnimationFrame(draw) : 0
    }
    const start = () => {
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(draw)
    }
    wake.current = start
    const onMove = (e: MouseEvent) => {
      if (calm()) return
      const box = canvas.getBoundingClientRect()
      mouse.x = Math.max(-1, Math.min(1, (e.clientX - box.left - box.width / 2) / (box.width / 2)))
      mouse.y = Math.max(-1, Math.min(1, (e.clientY - box.top - box.height / 2) / (box.height / 2)))
      start()
    }
    const onLeave = () => {
      mouse.x = mouse.y = 0
      start()
    }
    addEventListener('mousemove', onMove)
    document.documentElement.addEventListener('mouseleave', onLeave)
    const size = new ResizeObserver(start)
    size.observe(canvas)
    const theme = new MutationObserver(start)
    theme.observe(document.documentElement, { attributes: true })
    start()
    return () => {
      cancelAnimationFrame(frame)
      frame = 0
      removeEventListener('mousemove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
      size.disconnect()
      theme.disconnect()
    }
  }, [])

  return <canvas ref={ref} className="hand-mark" aria-hidden="true" />
}
