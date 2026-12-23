import type { Point } from '@realtime/motion'

/** The SignOS hand: drawn solid like the icon when the camera is off, and as a traced outline over the live picture. */

export type Hand = readonly Point[]

const read = (...n: number[]): Hand => Array.from({ length: 21 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }))

/** Wrist at 0, 0 and a palm that is 1 long, so any pose can turn into any other. */
export const OPEN = read(
  0, 0, -0.36, -0.2, -0.66, -0.46, -0.9, -0.72, -1.1, -0.94,
  -0.36, -0.96, -0.44, -1.4, -0.48, -1.68, -0.51, -1.92,
  -0.06, -1.0, -0.07, -1.5, -0.07, -1.82, -0.07, -2.08,
  0.23, -0.95, 0.31, -1.4, 0.35, -1.7, 0.38, -1.94,
  0.5, -0.82, 0.64, -1.15, 0.72, -1.37, 0.79, -1.57
)
/** From MediaPipe's published test photo, scaled to the same palm. */
const THUMB = read(
  0.601, 0.671, 0.597, 0.537, 0.541, 0.413, 0.470, 0.326, 0.446, 0.251, 0.383, 0.471, 0.317, 0.467, 0.416, 0.510, 0.452, 0.519,
  0.369, 0.550, 0.320, 0.556, 0.434, 0.583, 0.443, 0.564, 0.369, 0.619, 0.323, 0.628, 0.423, 0.643, 0.437, 0.622, 0.369, 0.682,
  0.337, 0.699, 0.402, 0.699, 0.418, 0.688
)
export const UP: Hand = place(THUMB, 0.2)
export const DOWN: Hand = UP.map((p) => ({ x: p.x, y: -2 - p.y }))

function place(hand: Hand, dx: number): Hand {
  const [w, k] = [hand[0]!, hand[9]!]
  const palm = Math.hypot(w.x - k.x, w.y - k.y)
  return hand.map((p) => ({ x: (p.x - w.x) / palm + 0.4 + dx, y: (p.y - w.y) / palm - 0.35 }))
}

const FINGERS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20]
]
const KNUCKLES = [1, 5, 9, 13, 17]
export const TIPS = [4, 8, 12, 16, 20]

/** Bends each finger toward its knuckle. 0 is straight, 1 is folded. */
export function bend(hand: Hand, folds: readonly number[]): Point[] {
  const out = hand.map((p) => ({ ...p }))
  FINGERS.forEach((finger, i) => {
    const root = hand[finger[0]!]!
    const keep = 1 - (folds[i] ?? 0) * 0.62
    for (const at of finger.slice(1)) out[at] = { x: root.x + (hand[at]!.x - root.x) * keep, y: root.y + (hand[at]!.y - root.y) * keep }
  })
  return out
}

export const mix = (a: Hand, b: Hand, t: number): Point[] => a.map((p, i) => ({ x: p.x + (b[i]!.x - p.x) * t, y: p.y + (b[i]!.y - p.y) * t }))

/** Around the palm, with a wrist that has some width. */
function palm(hand: Hand): Point[] {
  const [w, k] = [hand[0]!, hand[9]!]
  // Points to the thumb's side of the hand.
  const side = Math.sign((hand[17]!.x - w.x) * (k.y - w.y) - (hand[17]!.y - w.y) * (k.x - w.x)) || 1
  const across = { x: (k.y - w.y) * 0.17 * side, y: -(k.x - w.x) * 0.17 * side }
  return [{ x: w.x + across.x, y: w.y + across.y }, { x: w.x - across.x, y: w.y - across.y }, ...KNUCKLES.map((i) => hand[i]!)]
}

function line(ctx: CanvasRenderingContext2D, points: Point[]): void {
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
}

/** `scale` is the length of the palm in pixels. */
export function drawSolid(ctx: CanvasRenderingContext2D, hand: Point[], scale: number, color: string | CanvasGradient): void {
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = scale * 0.3
  ctx.beginPath()
  line(ctx, palm(hand))
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  for (const finger of FINGERS) {
    ctx.beginPath()
    line(ctx, finger.map((i) => hand[i]!))
    ctx.stroke()
  }
}

/** Traces a tracked hand. Two solid lines, light on dark, so it shows on any background. */
export function drawTrace(ctx: CanvasRenderingContext2D, hand: Point[], inner: string, outer: string, width: number): void {
  ctx.lineCap = ctx.lineJoin = 'round'
  for (const [color, w] of [
    [outer, width * 2.4],
    [inner, width]
  ] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = w
    ctx.beginPath()
    line(ctx, [0, ...KNUCKLES, 0].map((i) => hand[i]!))
    for (const finger of FINGERS) line(ctx, finger.map((i) => hand[i]!))
    ctx.stroke()
  }
}

/** A path that gets thicker toward its newest end, like ink. */
export function drawTrail(ctx: CanvasRenderingContext2D, points: Point[], color: string, width: number): void {
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  for (let i = 1; i < points.length; i++) {
    ctx.lineWidth = (width * i) / points.length
    ctx.beginPath()
    line(ctx, points.slice(i - 1, i + 1))
    ctx.stroke()
  }
}

/** The mouse pointer from the icon, with its tip at 0, 0. */
export const POINTER: Hand = [
  { x: 0, y: 0 },
  { x: 0, y: 0.82 },
  { x: 0.2, y: 0.63 },
  { x: 0.33, y: 0.93 },
  { x: 0.49, y: 0.86 },
  { x: 0.36, y: 0.57 },
  { x: 0.64, y: 0.57 }
]
