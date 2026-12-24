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
