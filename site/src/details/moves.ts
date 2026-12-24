import { movesOf, nearest, type Moves } from '@engine/moves'
import type { Point } from '../draw/canvas'

/** Compares two drawn lines with the app's own code. The app compares hands, so a pointing hand is moved along each line. */

/** A pointing hand around its fingertip, from the tracker. 1 is the length from the wrist to the middle knuckle. */
const POINTING: Point[] = [[-0.505, 1.519],[-0.216, 1.308],[-0.012, 0.962],[0.084, 0.683],[0.012, 0.462],[-0.337, 0.471],[-0.325, 0.125],[-0.156, 0.019],[0.0, 0.0],[-0.505, 0.519],[-0.361, 0.212],[-0.168, 0.433],[-0.144, 0.635],[-0.649, 0.625],[-0.493, 0.346],[-0.312, 0.548],[-0.312, 0.731],[-0.805, 0.788],[-0.625, 0.596],[-0.469, 0.721],[-0.481, 0.856]].map(([x, y]) => ({ x: x!, y: y! }))

const STEPS = 40
/** How large that hand is, next to the shorter side of the pad. It decides how far apart two lines may be. */
const HAND = 0.1
/** In hand lengths. The app leaves out hands that rest, and a short line looks like resting. */
const SHORTEST = 3

/** The same number of points for every line, so only its shape counts and not how fast it was drawn. */
export function evenly(line: Point[], steps = STEPS): Point[] {
  const far = [0]
  for (let i = 1; i < line.length; i++) far.push(far[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.y - line[i - 1]!.y))
  const all = far.at(-1)!
  let i = 1
  return Array.from({ length: steps }, (_, n) => {
    const at = (n / (steps - 1)) * all
    while (i < line.length - 1 && far[i]! < at) i++
    const [a, b] = [line[i - 1]!, line[i]!]
    const t = Math.min(1, Math.max(0, (at - far[i - 1]!) / (far[i]! - far[i - 1]! || 1)))
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
  })
}

/** `size` is the shorter side of the pad. Null when the line is too short. */
export function movesOfLine(line: Point[], size: number): Moves | null {
  if (line.length < 2) return null
  const k = size * HAND
  const length = line.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - line[i - 1]!.x, p.y - line[i - 1]!.y) : 0), 0)
  if (length < SHORTEST * k) return null
  return movesOf(evenly(line).map((tip) => [POINTING.map((p) => ({ x: ((tip.x + p.x * k) * 3) / 4, y: tip.y + p.y * k }))]))
}

export const sameMove = (moves: Moves, known: Moves): boolean => nearest(moves, [{ sentence: 'known', moves: known }]) !== null

/** Calm lines to draw for a visitor, around 0 and about 1 wide or tall. No two of them are the same movement. */
const curve = (at: (t: number) => [number, number]): Point[] =>
  Array.from({ length: STEPS }, (_, i) => {
    const [x, y] = at(i / (STEPS - 1))
    return { x, y }
  })
const TURN = Math.PI * 2
export const SHAPES: Point[][] = [
  // A loop, a wave, an arch and a hook.
  curve((t) => [t - 0.5 - 0.3 * Math.sin(t * TURN), 0.32 * Math.cos(t * TURN) - 0.05]),
  curve((t) => [t - 0.5, 0.3 * Math.sin(t * TURN * 1.5)]),
  curve((t) => [0.5 * Math.cos(t * Math.PI), 0.3 - 0.7 * Math.sin(t * Math.PI)]),
  curve((t) => [0.35 - 0.7 * t * t, t - 0.5])
]

/** `line` once more, moved to where the pad has room for it. */
export function again(line: Point[], w: number, h: number): Point[] {
  const shift = (of: 'x' | 'y', room: number) => {
    const at = line.map((p) => p[of])
    const [before, after] = [Math.min(...at), room - Math.max(...at)]
    return (after > before ? after : -before) * 0.4
  }
  const [x, y] = [shift('x', w), shift('y', h)]
  return line.map((p) => ({ x: p.x + x, y: p.y + y }))
}

/** A shape in the middle of the pad. */
export const placed = (shape: Point[], w: number, h: number): Point[] => shape.map((p) => ({ x: w / 2 + p.x * Math.min(w, h) * 0.6, y: h * 0.46 + p.y * Math.min(w, h) * 0.6 }))

/** One of the shapes that the app's own comparison tells apart from the line it knows. `n` picks another one each time. */
export function another(known: Moves, w: number, h: number, n: number): Point[] {
  const all = SHAPES.map((s) => placed(s, w, h)).filter((l) => !sameMove(movesOfLine(l, Math.min(w, h))!, known))
  return all[n % all.length]!
}
