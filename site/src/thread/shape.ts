/** Plain geometry for the ribbon and the hand line. No drawing, no page. */

export interface Point {
  x: number
  y: number
}
/** A corner of the route. */
export interface Way extends Point {
  /** How round the corner is. */
  r?: number
  /** Ribbon width from here on. */
  w?: number
  mark?: string
}
export interface Route {
  /** Evenly spaced. */
  points: Point[]
  widths: number[]
  step: number
  length: number
  /** How far along the route each marked corner is. */
  marks: Record<string, number>
}

const gap = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y)

/** Straight pieces with round corners, like a road on a map. */
export function route(ways: Way[], step = 10): Route {
  const dense: Point[] = [{ x: ways[0]!.x, y: ways[0]!.y }]
  const at: number[] = [0]
  let length = 0
  const add = (p: Point) => {
    const d = gap(dense.at(-1)!, p)
    if (d < 0.01) return
    length += d
    dense.push(p)
    at.push(length)
  }
  const corner: number[] = [0]
  for (let i = 1; i < ways.length; i++) {
    const [a, b, c] = [ways[i - 1]!, ways[i]!, ways[i + 1]]
    if (!c) {
      add({ x: b.x, y: b.y })
      corner.push(length)
      continue
    }
    const [ab, bc] = [gap(a, b) || 1, gap(b, c) || 1]
    const cut = Math.min(b.r ?? 0, ab / 2, bc / 2)
    const p0 = { x: b.x + ((a.x - b.x) / ab) * cut, y: b.y + ((a.y - b.y) / ab) * cut }
    const p3 = { x: b.x + ((c.x - b.x) / bc) * cut, y: b.y + ((c.y - b.y) / bc) * cut }
    add(p0)
    const n = Math.max(1, Math.ceil(cut / 6))
    // A cubic curve with these handles is a quarter circle on a right angle.
    const k = 0.5523
    const [p1, p2] = [
      { x: p0.x + (b.x - p0.x) * k, y: p0.y + (b.y - p0.y) * k },
      { x: p3.x + (b.x - p3.x) * k, y: p3.y + (b.y - p3.y) * k }
    ]
    for (let j = 1; j <= n; j++) {
      const t = j / n
      const u = 1 - t
      const [q0, q1, q2, q3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]
      add({ x: q0 * p0.x + q1 * p1.x + q2 * p2.x + q3 * p3.x, y: q0 * p0.y + q1 * p1.y + q2 * p2.y + q3 * p3.y })
      if (j === Math.ceil(n / 2)) corner.push(length)
    }
  }
  const marks: Record<string, number> = {}
  ways.forEach((w, i) => w.mark && (marks[w.mark] = corner[i]!))

  const points: Point[] = []
  const widths: number[] = []
  let j = 0
  let c = 0
  for (let s = 0; s <= length; s += step) {
    while (j < at.length - 2 && at[j + 1]! < s) j++
    const t = Math.min(1, Math.max(0, (s - at[j]!) / Math.max(0.001, at[j + 1]! - at[j]!)))
    points.push({ x: dense[j]!.x + (dense[j + 1]!.x - dense[j]!.x) * t, y: dense[j]!.y + (dense[j + 1]!.y - dense[j]!.y) * t })
    while (c < corner.length - 2 && corner[c + 1]! < s) c++
    const v = Math.min(1, Math.max(0, (s - corner[c]!) / Math.max(1, corner[c + 1]! - corner[c]!)))
    const [w0, w1] = [ways[c]!.w ?? 0, ways[c + 1]!.w ?? 0]
    widths.push(w0 + (w1 - w0) * v * v * (3 - 2 * v))
  }
  return { points, widths, step, length, marks }
}

/** The outline of a strip with this middle line. */
export function strip(points: Point[], widths: number[]): Point[] {
  const left: Point[] = []
  const right: Point[] = []
  for (let i = 0; i < points.length; i++) {
    const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(points.length - 1, i + 1)]!]
    const d = gap(a, b) || 1
    const [nx, ny] = [-(b.y - a.y) / d, (b.x - a.x) / d]
    const h = widths[i]! / 2
    const p = points[i]!
    left.push({ x: p.x + nx * h, y: p.y + ny * h })
    right.push({ x: p.x - nx * h, y: p.y - ny * h })
  }
  return [...left, ...right.reverse()]
}

/** The simplest knot, drawn flat from right to left, as corners for a smooth curve. Its left half mirrors the right one. */
const HALF: [number, number][] = [[4.3, 0], [3.7, 0], [3.0, -0.05], [2.1, -0.72], [0.9, -0.12], [-0.45, 1.05], [-1.45, 1.5], [-1.95, 0.5], [-1.2, -0.95]]
const KNOT: Point[] = [...HALF, [0, -1.45] as [number, number], ...HALF.map(([x, y]): [number, number] => [-x, y]).reverse()].map(([x, y]) => ({ x, y }))
/** How wide the knot is for a size of 1. */
export const KNOT_WIDE = 8.6

/** The knot between two places. `tight` goes from 0, a straight line, to 1. */
export function knot(from: Point, to: Point, size: number, tight: number, n = 90): Point[] {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n
    const line = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }
    // A curve that only comes near its corners never bends sharply.
    const s = Math.min(KNOT.length - 1.0001, t * (KNOT.length - 1))
    const k = Math.floor(s)
    const f = s - k
    const p = (j: number) => KNOT[Math.min(KNOT.length - 1, Math.max(0, k + j))]!
    const b = [(1 - f) ** 3, 3 * f ** 3 - 6 * f * f + 4, -3 * f ** 3 + 3 * f * f + 3 * f + 1, f ** 3].map((v) => v / 6)
    const sum = (axis: 'x' | 'y') => b.reduce((v, w, j) => v + w * p(j - 1)[axis], 0)
    return { x: line.x + (mid.x + sum('x') * size - line.x) * tight, y: line.y + (mid.y + sum('y') * size - line.y) * tight }
  })
}

export interface Cross {
  over: number
  under: number
}
/** Where a line crosses itself: the two places on it. `firstOver` says for each crossing, in order, whether the earlier part is on top. */
export function crossings(line: Point[], firstOver: (n: number) => boolean = () => false): Cross[] {
  const found: [number, number][] = []
  for (let i = 0; i < line.length - 1; i++)
    for (let j = i + 3; j < line.length - 1; j++) {
      const [a, b, c, d] = [line[i]!, line[i + 1]!, line[j]!, line[j + 1]!]
      // Far apart: no need to look closer.
      const away = Math.abs(a.x - c.x) + Math.abs(a.y - c.y)
      if (away > 60) {
        j += Math.floor((away - 60) / 80)
        continue
      }
      const [rx, ry, sx, sy] = [b.x - a.x, b.y - a.y, d.x - c.x, d.y - c.y]
      const m = rx * sy - ry * sx
      if (Math.abs(m) < 1e-9) continue
      const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / m
      const v = ((c.x - a.x) * ry - (c.y - a.y) * rx) / m
      if (t >= 0 && t < 1 && v >= 0 && v < 1) found.push([i, j])
    }
  return found.sort((a, b) => a[0] - b[0]).map(([i, j], n) => (firstOver(n) ? { over: i, under: j } : { over: j, under: i }))
}

export interface Loop {
  x: number
  y: number
  r: number
}
/**
 * Looks for a loop at the end of a drawn line. Any rough loop counts: it has to turn nearly all the way round and come back near its start.
 * `strict` is for a mouse that only passes by, so that nobody opens the page by accident.
 */
export function findLoop(line: Point[], strict = false): Loop | null {
  if (line.length < 8) return null
  const end = line.at(-1)!
  let length = 0
  let turn = 0
  let lastAngle: number | null = null
  for (let i = line.length - 2; i >= 0; i--) {
    const [p, q] = [line[i]!, line[i + 1]!]
    length += gap(p, q)
    const angle = Math.atan2(q.y - p.y, q.x - p.x)
    if (lastAngle !== null) {
      let d = lastAngle - angle
      if (d > Math.PI) d -= 2 * Math.PI
      if (d < -Math.PI) d += 2 * Math.PI
      turn += d
    }
    lastAngle = angle
    if (length < (strict ? 340 : 160)) continue
    const part = line.slice(i)
    const x = part.reduce((s, a) => s + a.x, 0) / part.length
    const y = part.reduce((s, a) => s + a.y, 0) / part.length
    const far = part.map((a) => Math.hypot(a.x - x, a.y - y))
    const r = far.reduce((s, a) => s + a, 0) / far.length
    const uneven = Math.sqrt(far.reduce((s, a) => s + (a - r) ** 2, 0) / far.length) / r
    if (Math.abs(turn) > (strict ? 5.4 : 4.4) && gap(p, end) < r * (strict ? 0.6 : 0.95) && uneven < (strict ? 0.3 : 0.5) && r > (strict ? 45 : 22)) return { x, y, r }
  }
  return null
}

/** Moves and scales a line so that it fills a box. */
export function fit(line: Point[], box: { x: number; y: number; w: number; h: number }): Point[] {
  const [xs, ys] = [line.map((p) => p.x), line.map((p) => p.y)]
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const [sx, sy] = [box.w / Math.max(1, x1 - x0), box.h / Math.max(1, y1 - y0)]
  return line.map((p) => ({ x: box.x + (p.x - x0) * sx, y: box.y + (p.y - y0) * sy }))
}

/** Draws a round line through points. Works on a canvas and on a path. */
export function trace(to: Pick<Path2D, 'moveTo' | 'lineTo' | 'quadraticCurveTo'>, line: Point[]): void {
  if (line.length < 2) return
  to.moveTo(line[0]!.x, line[0]!.y)
  for (let i = 1; i < line.length - 1; i++) to.quadraticCurveTo(line[i]!.x, line[i]!.y, (line[i]!.x + line[i + 1]!.x) / 2, (line[i]!.y + line[i + 1]!.y) / 2)
  to.lineTo(line.at(-1)!.x, line.at(-1)!.y)
}
/** The same line as text for an SVG path. */
export function traceText(line: Point[], close = false): string {
  let d = ''
  const n = (v: number) => v.toFixed(1)
  trace({ moveTo: (x, y) => void (d += `M${n(x)} ${n(y)}`), lineTo: (x, y) => void (d += `L${n(x)} ${n(y)}`), quadraticCurveTo: (a, b, x, y) => void (d += `Q${n(a)} ${n(b)} ${n(x)} ${n(y)}`) }, line)
  return close ? `${d}Z` : d
}
