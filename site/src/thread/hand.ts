import hands from '../data/hands.json'
import type { Point } from './shape'

/** The hand on this page is drawn from the 21 points the app's tracker finds. Its movement is the tracked movement of the synthetic avatar. */

/** Pictures in the clip, 20 a second. */
export const FRAMES = hands.hands[1]!.length
export const SECONDS = hands.length
/** The clip is 720 x 576. Points come back in a picture that is 1 wide. */
export const TALL = 576 / 720
export const TIP = 8

const unpack = (flat: number[]): Point[] => Array.from({ length: 21 }, (_, i) => ({ x: flat[i * 2]! / 1000, y: (flat[i * 2 + 1]! / 1000) * TALL }))
const [LEFT, RIGHT] = hands.hands.map((side) => (side as (number[] | null)[]).map((f) => f && unpack(f))) as [(Point[] | null)[], Point[][]]

/** The hand at a moment between two pictures. The left one is not always in view. */
export function handAt(side: 'left' | 'right', frame: number): Point[] | null {
  const list = side === 'left' ? LEFT : RIGHT
  const i = Math.min(FRAMES - 1, Math.max(0, frame))
  const [a, b] = [list[Math.floor(i)], list[Math.min(FRAMES - 1, Math.ceil(i))]]
  if (!a || !b) return a ?? b ?? null
  const t = i % 1
  return a.map((p, j) => ({ x: p.x + (b[j]!.x - p.x) * t, y: p.y + (b[j]!.y - p.y) * t }))
}

/** Where the fingertip goes. The tracker jitters, so each place is the middle of its neighbors. */
export const TIP_PATH: Point[] = RIGHT.map((_, i) => {
  const near = RIGHT.slice(Math.max(0, i - 1), i + 2)
  return { x: near.reduce((s, h) => s + h[TIP]!.x, 0) / near.length, y: near.reduce((s, h) => s + h[TIP]!.y, 0) / near.length }
})

/** A pointing hand from the clip, around its fingertip. 1 is the length from the wrist to the middle knuckle. */
export const POINTING: Point[] = (() => {
  const h = RIGHT[30]!
  const tip = h[TIP]!
  const size = Math.hypot(h[9]!.x - h[0]!.x, h[9]!.y - h[0]!.y)
  return h.map((p) => ({ x: (p.x - tip.x) / size, y: (p.y - tip.y) / size }))
})()

const FINGERS = [
  [17, 18, 19, 20],
  [13, 14, 15, 16],
  [9, 10, 11, 12],
  [5, 6, 7, 8],
  [1, 2, 3, 4]
]
const PALM = [0, 1, 5, 9, 13, 17]

export interface HandLook {
  fill: string
  /** Drawn around every finger, so they stay apart. */
  edge: string
  dots: string
  /** Finger thickness in pixels. */
  thick: number
}
export function drawHand(ctx: CanvasRenderingContext2D, at: Point[], { fill, edge, dots, thick }: HandLook): void {
  ctx.lineCap = ctx.lineJoin = 'round'
  const line = (ids: number[], close = false) => {
    ctx.beginPath()
    ids.forEach((i, n) => (n ? ctx.lineTo(at[i]!.x, at[i]!.y) : ctx.moveTo(at[i]!.x, at[i]!.y)))
    if (close) ctx.closePath()
  }
  const rim = Math.max(2, thick * 0.12)
  line(PALM, true)
  ctx.strokeStyle = edge
  ctx.lineWidth = thick * 1.1 + rim * 2
  ctx.stroke()
  ctx.strokeStyle = ctx.fillStyle = fill
  ctx.lineWidth = thick * 1.1
  ctx.stroke()
  ctx.fill()
  for (const finger of FINGERS) {
    line(finger)
    ctx.strokeStyle = edge
    ctx.lineWidth = thick + rim * 2
    ctx.stroke()
    ctx.strokeStyle = fill
    ctx.lineWidth = thick
    ctx.stroke()
    // The root of the finger joins the palm again.
    line([finger[0]!, finger[0]!])
    ctx.lineWidth = thick * 1.02
    ctx.stroke()
  }
  ctx.fillStyle = dots
  at.forEach((p, i) => {
    ctx.beginPath()
    ctx.arc(p.x, p.y, thick * (i === TIP ? 0.3 : 0.13), 0, 7)
    ctx.fill()
  })
}

/** The orange line. A light edge keeps it readable on blue. */
export function drawLine(ctx: CanvasRenderingContext2D, draw: () => void, width: number, line: string, edge: string | null): void {
  ctx.lineCap = ctx.lineJoin = 'round'
  if (edge) {
    ctx.strokeStyle = edge
    ctx.lineWidth = width * 2.1
    draw()
    ctx.stroke()
  }
  ctx.strokeStyle = line
  ctx.lineWidth = width
  draw()
  ctx.stroke()
}

/** Colors live in tokens.css. A canvas has to ask for them. */
const known = new Map<string, string>()
export function color(name: string): string {
  if (!known.has(name)) known.set(name, getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim())
  return known.get(name)!
}

/** Gives a canvas as many pixels as it shows, and at most two for each. Returns the size it has on the page. */
export function sharpen(canvas: HTMLCanvasElement, w = canvas.clientWidth, h = canvas.clientHeight, most = 2): { w: number; h: number } {
  const dpr = Math.min(devicePixelRatio || 1, most)
  const [pw, ph] = [Math.round(w * dpr), Math.round(h * dpr)]
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  canvas.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
  return { w, h }
}
