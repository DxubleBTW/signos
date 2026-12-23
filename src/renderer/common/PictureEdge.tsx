import { useEffect, useRef } from 'react'
import { onHands } from '@realtime/hands'
import { around, createEdge, EDGE_POINTS, type Mood } from '../lib/edge'
import { calm, circle, fresh, tones } from './HandMark'

const CORNER = 26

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
      const half = (i: number) => {
        const [a, b] = [dots[i % EDGE_POINTS]!, dots[(i + 1) % EDGE_POINTS]!]
        return [(a.x + b.x) / 2, (a.y + b.y) / 2] as const
      }
      ctx.fillStyle = getComputedStyle(canvas).color
      ctx.beginPath()
      ctx.moveTo(...half(EDGE_POINTS - 1))
      dots.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, ...half(i)))
      ctx.fill()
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
      tone: i % 4,
      wait: Math.random() * 0.18
    }))
    let frame = 0
    const draw = (now: number) => {
      const { w, h } = fresh(canvas, ctx)
      const style = getComputedStyle(canvas)
      const paint = [...tones(style.getPropertyValue('--ball'), style.color, style.getPropertyValue('--accent')), style.color]
      for (const b of balls) {
        const t = (now - began) / 1000 - b.wait
        if (t < 0) continue
        ctx.fillStyle = paint[b.tone]!
        circle(ctx, (b.x + b.vx * t) * w, h + b.r - (b.vy * t - 1.75 * t * t) * h, b.r)
      }
      if (now - began < BURST_MS) frame = requestAnimationFrame(draw)
      else ctx.clearRect(0, 0, w, h)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={ref} className="burst" aria-hidden="true" />
}
