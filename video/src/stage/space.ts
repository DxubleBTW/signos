import { Vector3 } from 'three'
import { clamp, mix, smooth } from '../ease'

/** The camera never moves. Places in the film are given in pixels of the 1920 by 1080 picture, and as a depth. */
export const W = 1920
export const H = 1080
export const FAR = 16
export const FOV = 28
/** Pixels for one unit at depth 0. */
export const PX = H / 2 / (Math.tan((FOV * Math.PI) / 360) * FAR)

export function place(x: number, y: number, z = 0, to = new Vector3()): Vector3 {
  const f = (FAR - z) / FAR / PX
  return to.set((x - W / 2) * f, (H / 2 - y) * f, z)
}

/** The computer: where its middle is, its width in pixels, and how it is turned. */
export interface Pose {
  x: number
  y: number
  wide: number
  tip: number
  turn: number
  lid: number
}
export const pose = (x: number, y: number, wide: number, tip = 0.3, turn = -0.4, lid = 1): Pose => ({ x, y, wide, tip, turn, lid })

/** The computer as it faces the viewer, with its screen `s` pixels large for each pixel of the desktop, and the desktop point (dx, dy) at (x, y). */
export interface Facing {
  s: number
  dx: number
  dy: number
  x: number
  y: number
}
export const facing = (s: number, dx = 640, dy = 400, x = 960, y = 470): Facing => ({ s, dx, dy, x, y })

/** A value that moves from one stop to the next. Each stop says when it starts, how long it takes and where it goes. */
export type Stop<T> = readonly [at: number, long: number, to: T]
export function along<T extends object>(t: number, stops: readonly Stop<T>[]): T {
  let now = stops[0]![2]
  for (const [at, long, to] of stops) {
    if (t <= at) break
    const f = long ? smooth((t - at) / long) : 1
    now = Object.fromEntries(Object.entries(to).map(([k, v]) => [k, k === 's' || k === 'wide' ? Math.exp(mix(Math.log((now as Record<string, number>)[k]!), Math.log(v as number), f)) : mix((now as Record<string, number>)[k]!, v as number, f)])) as T
  }
  return now
}

/** A smooth way through points that each have a time. */
export type Way = readonly (readonly [at: number, x: number, y: number, z: number])[]
export function on(way: Way, t: number, to = new Vector3()): Vector3 {
  const last = way.length - 1
  const u = clamp(t, way[0]![0], way[last]![0])
  let i = way.findIndex((w) => w[0] > u) - 1
  if (i < 0) i = last - 1
  const [a, b, c, d] = [way[Math.max(0, i - 1)]!, way[i]!, way[i + 1]!, way[Math.min(last, i + 2)]!]
  const f = (u - b[0]) / (c[0] - b[0])
  const [x, y, z] = [1, 2, 3].map((k) => {
    const [p, q, r, s] = [a[k]!, b[k]!, c[k]!, d[k]!]
    return 0.5 * (2 * q + (r - p) * f + (2 * p - 5 * q + 4 * r - s) * f * f + (3 * q - p - 3 * r + s) * f * f * f)
  })
  return place(x!, y!, z!, to)
}
/** A cord that flies along a way, with a tail that takes `long` seconds. */
export function flight(way: Way, t: number, long: number, n = 90): Vector3[] {
  const from = Math.max(way[0]![0], t - long)
  const to = Math.min(t, way.at(-1)![0])
  if (to - from < 0.02) return []
  return Array.from({ length: n }, (_, i) => on(way, mix(from, to, i / (n - 1))))
}
