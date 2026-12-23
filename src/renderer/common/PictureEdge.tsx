import { useEffect, useRef } from 'react'
import { onHands } from '@realtime/hands'
import { around, createEdge, EDGE_POINTS, type Mood } from '../lib/edge'
import { calm } from './HandMark'
import { fill, fresh, jellies, loop, paintBall, type Fade } from './paint'

const CORNER = 26
/** The color of the edge says it too: yellow while it reads or asks, cream while it works, pink otherwise. */
const TONE: Record<Mood, number> = { wait: 1, sign: 0, work: 2, ask: 0, stop: 1 }
const blend = (a: Fade, b: Fade, t: number): Fade => (t >= 1 ? b : [`color-mix(in srgb, ${b[0]} ${Math.round(t * 100)}%, ${a[0]})`, `color-mix(in srgb, ${b[1]} ${Math.round(t * 100)}%, ${a[1]})`])

/**
 * Behind the picture: an edge that swells where the user's hands move, and shows what SignOS is doing.
 * It is drawn around the element marked `data-main` in the same parent.
 */
export function PictureEdge({ mood, mirrored, beat }: { mood: Mood; mirrored: boolean; /** Goes up when something arrives, like a new word. */ beat: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ mood, mirrored })
  latest.current = { mood, mirrored }
  const edge = useRef(createEdge())
  const seen = useRef(beat)

  useEffect(() => {
    if (beat > seen.current) edge.current.bump(9)
    seen.current = beat
  }, [beat])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    let frame = 0
    let last = performance.now()
    const tone = { from: TONE[latest.current.mood], to: TONE[latest.current.mood], at: 1 }

    const stop = onHands(({ hands }) => {
      const middles = hands.map((hand) => {
        const x = hand.reduce((sum, p) => sum + p.x, 0) / hand.length
        return { x: latest.current.mirrored ? 1 - x : x, y: hand.reduce((sum, p) => sum + p.y, 0) / hand.length }
      })
      edge.current.see(middles, performance.now())
    })

    const draw = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000)
      last = now
      frame = requestAnimationFrame(draw)
      const main = canvas.parentElement?.querySelector<HTMLElement>('[data-main]')
      fresh(canvas, ctx)
      if (!main) return
      const [w, h] = [main.offsetWidth, main.offsetHeight]
      const out = calm() ? new Array<number>(EDGE_POINTS).fill(5) : edge.current.step(dt, latest.current.mood, { w, h })
      const dots = out.map((far, i) => {
        const p = around(i / EDGE_POINTS, w, h, CORNER)
        return { x: main.offsetLeft + p.x + p.nx * far, y: main.offsetTop + p.y + p.ny * far }
      })
      const wanted = TONE[latest.current.mood]
      if (wanted !== tone.to) Object.assign(tone, { from: tone.to, to: wanted, at: 0 })
      tone.at = Math.min(1, tone.at + dt * 4)
      const { fades, shine } = jellies(canvas)
      ctx.fillStyle = fill(ctx, blend(fades[tone.from]!, fades[tone.to]!, tone.at), main.offsetTop - 10, main.offsetTop + h + 10)
      loop(ctx, dots)
      ctx.fill()
      // The light on the top left corner.
      ctx.strokeStyle = shine
      ctx.lineCap = 'round'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      for (let i = Math.round(EDGE_POINTS * 0.8); i < EDGE_POINTS * 0.93; i++) {
        const p = around(i / EDGE_POINTS, w, h, CORNER)
        const far = out[i]! - 3
        if (far < 1.5) continue
        ctx.lineTo(main.offsetLeft + p.x + p.nx * far, main.offsetTop + p.y + p.ny * far)
      }
      ctx.stroke()
    }
    frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      stop()
    }
  }, [])

  return <canvas ref={ref} className="picture-edge" aria-hidden="true" />
}

const BURST_MS = 1500

/** Balls thrown up in front of the picture, once, when something worked. */
export function Burst() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (calm()) return
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const began = performance.now()
    const balls = Array.from({ length: 18 }, (_, i) => ({
      x: 0.04 + 0.92 * ((i * 0.618) % 1),
      vx: (Math.random() - 0.5) * 0.35,
      vy: 1.45 + Math.random() * 0.85,
      r: 5 + Math.random() ** 1.5 * 14,
      tone: i % 3,
      wait: Math.random() * 0.18
    }))
    let frame = 0
    const draw = (now: number) => {
      const { w, h } = fresh(canvas, ctx)
      const { fades, shine } = jellies(canvas)
      for (const b of balls) {
        const t = (now - began) / 1000 - b.wait
        if (t < 0) continue
        const ball = { x: (b.x + b.vx * t) * w, y: h + b.r - (b.vy * t - 1.75 * t * t) * h, r: b.r, vx: b.vx * w, vy: -(b.vy - 3.5 * t) * h }
        paintBall(ctx, ball, fades[b.tone]!, shine)
      }
      if (now - began < BURST_MS) frame = requestAnimationFrame(draw)
      else ctx.clearRect(0, 0, w, h)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={ref} className="burst" aria-hidden="true" />
}
