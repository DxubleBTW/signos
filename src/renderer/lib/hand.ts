import type { Point } from '@realtime/motion'

/** Draws the hands that SignOS follows over the live picture. */

const FINGERS = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20]
]
const KNUCKLES = [1, 5, 9, 13, 17]
export const TIPS = [4, 8, 12, 16, 20]

function line(ctx: CanvasRenderingContext2D, points: Point[]): void {
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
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
