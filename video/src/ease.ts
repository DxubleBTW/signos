/** Movement as plain functions of time, so any frame can be drawn on its own. */
export const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (t: number) => ((t = clamp(t)), t * t * t * (t * (t * 6 - 15) + 10))
/** From 0 to 1 between two moments. */
export const go = (t: number, from: number, long: number) => smooth((t - from) / long)
/** Quick at first, then it settles. For things that arrive. */
export const arrive = (t: number, from: number, long: number) => 1 - (1 - clamp((t - from) / long)) ** 4
/** 0 before `from`, then a spring that swings a little past 1. `speed` is swings for each second. */
export function spring(t: number, from = 0, speed = 1.7, damp = 0.45): number {
  const s = t - from
  if (s <= 0) return 0
  const w = speed * Math.PI * 2
  const d = w * Math.sqrt(1 - damp * damp)
  return 1 - Math.exp(-damp * w * s) * (Math.cos(d * s) + ((damp * w) / d) * Math.sin(d * s))
}
