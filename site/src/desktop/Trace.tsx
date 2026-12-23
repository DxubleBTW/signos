import { useEffect, useMemo, useRef } from 'react'
import { useMotion } from '../motion'

/** The orange line. It follows a fingertip: from the tracked clip, or from the visitor's camera. */

const [W, H, PAD] = [70, 40, 5]
/** How many points stay on screen: a second and a half of movement. */
const TAIL = 30

/** The tracker jitters, and it swaps hands now and then. This skips the jumps and rounds the rest. */
export function calm(points: readonly (readonly number[])[]): number[][] {
  let last = points[0] ?? [0, 0]
  const kept = points.map((p) => {
    const far = Math.hypot(p[0]! - last[0]!, p[1]! - last[1]!)
    const step = far > 0.12 ? 0.12 / far : 1
    last = [last[0]! + (p[0]! - last[0]!) * step, last[1]! + (p[1]! - last[1]!) * step]
    return last
  })
  return kept.map((_, i) => {
    const near = kept.slice(Math.max(0, i - 3), i + 4)
    return [0, 1].map((axis) => near.reduce((sum, p) => sum + p[axis]!, 0) / near.length)
  })
}

export function lineOf(points: readonly (readonly number[])[], box = points): string {
  if (points.length < 2) return ''
  const xs = box.map((p) => p[0]!)
  const ys = box.map((p) => p[1]!)
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)]
  const [w, h] = [Math.max(Math.max(...xs) - x0, 0.06), Math.max(Math.max(...ys) - y0, 0.06)]
  const at = points.map((p) => [PAD + ((p[0]! - x0) / w) * (W - PAD * 2), PAD + ((p[1]! - y0) / h) * (H - PAD * 2)] as const)
  let d = `M${at[0]![0].toFixed(1)} ${at[0]![1].toFixed(1)}`
  // Curves through the middle between points hide the tracker's jitter.
  for (let i = 1; i < at.length - 1; i++) {
    const [a, b] = [at[i]!, at[i + 1]!]
    d += `Q${a[0].toFixed(1)} ${a[1].toFixed(1)} ${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`
  }
  return d
}

export function Trace({ points: raw, now }: { points: readonly (readonly number[])[]; now?: () => number }) {
  const path = useRef<SVGPathElement>(null)
  const tip = useRef<SVGCircleElement>(null)
  const motion = useMotion()
  const moves = motion && now !== undefined
  const points = useMemo(() => calm(raw), [raw])
  const still = lineOf(points.slice(8, 8 + TAIL), points)
  useEffect(() => {
    if (!moves) return
    let frame = 0
    const draw = () => {
      const end = Math.max(8, Math.min(points.length, Math.round(now() * 20)))
      const d = lineOf(points.slice(Math.max(0, end - TAIL), end), points)
      path.current?.setAttribute('d', d)
      const [x, y] = d.split(' ').slice(-2).map((n) => n.split('Q').pop()!)
      tip.current?.setAttribute('cx', x!)
      tip.current?.setAttribute('cy', y!)
      frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      path.current?.setAttribute('d', still)
    }
  }, [points, moves])
  return (
    <svg className="trace" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false">
      <path ref={path} d={still} />
      {moves && <circle ref={tip} r={4} cx={-9} cy={-9} />}
    </svg>
  )
}
