import type { Ball } from '../lib/pit'

/** Jelly on a canvas: a color fade from top to bottom, and a wet highlight at the top left. The colors come from base.css. */
export type Fade = readonly [top: string, bottom: string]
export interface Jellies {
  /** yellow, pink and cream, in the order of `tone`. */
  fades: readonly Fade[]
  hand: Fade
  pointer: string
  shine: string
}

interface Point {
  x: number
  y: number
}

export function jellies(el: Element): Jellies {
  const style = getComputedStyle(el)
  const read = (name: string) => style.getPropertyValue(name).trim()
  const fade = (name: string): Fade => [read(`--${name}-top`), read(`--${name}-low`)]
  return { fades: [fade('sun'), fade('berry'), fade('milk')], hand: fade('hand'), pointer: read('--pointer'), shine: read('--shine') }
}

export function fill(ctx: CanvasRenderingContext2D, [top, low]: Fade, from: number, to: number): CanvasGradient {
  const g = ctx.createLinearGradient(0, from, 0, to)
  g.addColorStop(0, top)
  g.addColorStop(1, low)
  return g
}

export function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath()
  ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
  ctx.fill()
}

/** A smooth closed line through the points. */
export function loop(ctx: CanvasRenderingContext2D, points: readonly Point[]): void {
  const half = (i: number) => {
    const [a, b] = [points[i % points.length]!, points[(i + 1) % points.length]!]
    return [(a.x + b.x) / 2, (a.y + b.y) / 2] as const
  }
  ctx.beginPath()
  ctx.moveTo(...half(points.length - 1))
  points.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, ...half(i)))
}

export function shine(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, r: number): void {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.ellipse(x, y, r, r * 0.46, -0.5, 0, Math.PI * 2)
  ctx.fill()
}

export function paintBall(ctx: CanvasRenderingContext2D, b: Pick<Ball, 'x' | 'y' | 'r' | 'vx' | 'vy'>, fade: Fade, light: string): void {
  // Fast balls stretch a little.
  const fast = Math.min(0.28, Math.hypot(b.vx, b.vy) / 3200)
  const way = Math.atan2(b.vy, b.vx)
  ctx.save()
  ctx.translate(b.x, b.y)
  ctx.rotate(way)
  ctx.scale(1 + fast, 1 - fast)
  ctx.rotate(-way)
  ctx.fillStyle = fill(ctx, fade, -b.r, b.r)
  circle(ctx, 0, 0, b.r)
  shine(ctx, light, -b.r * 0.32, -b.r * 0.46, b.r * 0.28)
  ctx.restore()
}

/** Matches a canvas to its size on screen and clears it. */
export function fresh(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): { w: number; h: number } {
  const { clientWidth: w, clientHeight: h } = canvas
  const dpr = devicePixelRatio
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr)
    canvas.height = Math.round(h * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { w, h }
}
