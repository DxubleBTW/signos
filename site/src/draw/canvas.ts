/** Small helpers for drawing on a canvas. */

export interface Point {
  x: number
  y: number
}
/** The tip of the index finger in the tracker's 21 points. */
export const TIP = 8

/** A smooth line through the points. */
export function trace(to: Pick<Path2D, 'moveTo' | 'lineTo' | 'quadraticCurveTo'>, line: Point[]): void {
  if (line.length < 2) return
  to.moveTo(line[0]!.x, line[0]!.y)
  for (let i = 1; i < line.length - 1; i++) to.quadraticCurveTo(line[i]!.x, line[i]!.y, (line[i]!.x + line[i + 1]!.x) / 2, (line[i]!.y + line[i + 1]!.y) / 2)
  to.lineTo(line.at(-1)!.x, line.at(-1)!.y)
}

/** The line that follows a hand. A light edge keeps it readable on a video. */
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
