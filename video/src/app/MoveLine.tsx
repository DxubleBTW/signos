import { useContext, useLayoutEffect, useRef } from 'react'
import { drawTrail } from '../../../src/renderer/lib/hand'
import { Clock } from './clock'

/** Stands in for src/renderer/common/MoveLine.tsx: the same drawing, from the path that the film gives. */
export function MoveLine() {
  const ref = useRef<HTMLCanvasElement>(null)
  const path = useContext(Clock).path.slice(-22)
  useLayoutEffect(() => {
    const canvas = ref.current!
    const [w, h, dpr] = [60, 48, 4]
    canvas.width = w * dpr
    canvas.height = h * dpr
    const ctx = canvas.getContext('2d')!
    ctx.scale(dpr, dpr)
    if (path.length < 2) return
    const [xs, ys] = [path.map((p) => p[0]!), path.map((p) => p[1]!)]
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const k = Math.min((w - 10) / Math.max(right - left, 0.12), (h - 10) / Math.max(bottom - top, 0.12))
    const points = path.map((p) => ({ x: w / 2 + (p[0]! - (left + right) / 2) * k, y: h / 2 + (p[1]! - (top + bottom) / 2) * k }))
    const color = getComputedStyle(canvas).getPropertyValue('--trace')
    drawTrail(ctx, points, color, 5)
    const tip = points.at(-1)!
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(tip.x, tip.y, 3.5, 0, 7)
    ctx.fill()
  })
  return <canvas ref={ref} className="move-line" />
}
