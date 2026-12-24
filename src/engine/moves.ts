/**
 * Compares how two signed sentences move. It only knows sentences that the user taught it, and it runs on this PC.
 * A sentence is a list of frames, a frame is the hands in view, and a hand is 21 points from 0 to 1 across the picture.
 */

export interface Spot {
  x: number
  y: number
}
export type Hand = Spot[]
export type Frame = Hand[]

const WRIST = 0
const MIDDLE_KNUCKLE = 9
/** The picture is 4:3, so x is stretched to the unit of y. */
const WIDE = 4 / 3
const FEWEST_FRAMES = 5
/** Longer sentences are thinned out to this many, so that comparing with every example stays quick. A command takes 15 to 60. */
const MOST_FRAMES = 64
/** What a hand costs that only one of the two has in view, in hand lengths. The tracker loses a hand now and then. */
const LOST_HAND = 1
const PLACE_WEIGHT = 0.6
/** Slower than this, in hand lengths per frame, at either end of a sentence is resting. */
const RESTING = 0.06

// Math.hypot is several times slower, and this runs millions of times.
const far = (a: Spot, b: Spot) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
const middle = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]!

interface Pose {
  /** Where the wrist is, from the middle of the sentence, in hand lengths. */
  at: Spot
  /** The other points, from the wrist, in hand lengths. */
  shape: Spot[]
}
export type Moves = Pose[][]

/** Where, how large and how fast someone signs does not count. Null when there is too little to compare. */
export function movesOf(frames: Frame[]): Moves | null {
  const flat = frames.map((f) => f.filter((h) => h.length === 21).map((h) => h.map((p) => ({ x: p.x * WIDE, y: p.y }))))
  const speed = (i: number): number => {
    const now = flat[i]!
    const before = flat[i - 1]
    if (!before || !now.length || !before.length) return now.length === before?.length ? 0 : 1
    return Math.max(...now.map((h) => {
      const size = far(h[WRIST]!, h[MIDDLE_KNUCKLE]!) || 1
      return Math.min(...before.map((b) => h.reduce((sum, p, k) => sum + far(p, b[k]!), 0) / 21 / size))
    }))
  }
  let from = 0
  let to = flat.length
  while (from < to && (!flat[from]!.length || (from + 1 < to && speed(from + 1) < RESTING))) from++
  while (to > from && (!flat[to - 1]!.length || speed(to - 1) < RESTING)) to--
  const all = flat.slice(from, to)
  const kept = all.length <= MOST_FRAMES ? all : Array.from({ length: MOST_FRAMES }, (_, i) => all[Math.round((i * (all.length - 1)) / (MOST_FRAMES - 1))]!)
  const hands = kept.flat()
  if (kept.length < FEWEST_FRAMES || !hands.length) return null

  const size = middle(hands.map((h) => far(h[WRIST]!, h[MIDDLE_KNUCKLE]!))) || 1
  const x = middle(hands.map((h) => h[WRIST]!.x))
  const y = middle(hands.map((h) => h[WRIST]!.y))
  return kept.map((f) =>
    f.map((h) => ({
      at: { x: (h[WRIST]!.x - x) / size, y: (h[WRIST]!.y - y) / size },
      shape: h.slice(1).map((p) => ({ x: (p.x - h[WRIST]!.x) / size, y: (p.y - h[WRIST]!.y) / size }))
    }))
  )
}

const apart = (a: Pose, b: Pose) => a.shape.reduce((sum, p, i) => sum + far(p, b.shape[i]!), 0) / a.shape.length + PLACE_WEIGHT * far(a.at, b.at)

function frameApart(a: Pose[], b: Pose[]): number {
  if (!a.length && !b.length) return 0
  const [few, many] = a.length <= b.length ? [a, b] : [b, a]
  if (!few.length) return LOST_HAND
  if (many.length === 1) return apart(few[0]!, many[0]!)
  if (few.length === 1) return (Math.min(apart(few[0]!, many[0]!), apart(few[0]!, many[1]!)) + LOST_HAND) / 2
  return Math.min(apart(few[0]!, many[0]!) + apart(few[1]!, many[1]!), apart(few[0]!, many[1]!) + apart(few[1]!, many[0]!)) / 2
}

/** Dynamic time warping: 0 is the same movement. Speed may differ up to about two times. */
export function movesApart(a: Moves, b: Moves): number {
  if (a.length > b.length * 2.2 || b.length > a.length * 2.2) return Infinity
  const n = a.length
  const m = b.length
  const band = Math.max(Math.abs(n - m), Math.ceil(Math.max(n, m) * 0.3)) + 1
  let row = new Array<number>(m + 1).fill(Infinity)
  row[0] = 0
  for (let i = 1; i <= n; i++) {
    const next = new Array<number>(m + 1).fill(Infinity)
    const mid = Math.round((i * m) / n)
    for (let j = Math.max(1, mid - band); j <= Math.min(m, mid + band); j++) {
      const cost = frameApart(a[i - 1]!, b[j - 1]!)
      // Both step together counts twice, so a slow path and a straight one are compared fairly.
      next[j] = Math.min(row[j - 1]! + 2 * cost, row[j]! + cost, next[j - 1]! + cost)
    }
    row = next
  }
  return row[m]! / (n + m)
}

export interface Example {
  sentence: string
  moves: Moves
  /** What the sentence asks for. Two sentences with the same meaning do not compete. */
  means?: string
}
/** Further apart than this is a different sentence. Both limits were set on generated signers, not on people. See `tools/accuracy`. */
const NEAR = 0.9
/** With only a few sentences to compare with, the second best says little, so the best has to be closer. */
const NEAR_AMONG_FEW = 0.65
const FEW = 5
/** The second best sentence has to be this much further away. */
const CLEARLY = 0.85

/** Up to this far apart, it is worth asking whether the user meant it. */
const WORTH_ASKING = 1.2

/** The closest example of each meaning, closest first. */
function ranked(moves: Moves, examples: Example[]): { sentence: string; apart: number }[] {
  const best = new Map<string, { sentence: string; apart: number }>()
  for (const { sentence, means = sentence, moves: known } of examples) {
    const apart = movesApart(moves, known)
    if (apart < (best.get(means)?.apart ?? Infinity)) best.set(means, { sentence, apart })
  }
  return [...best.values()].sort((a, b) => a.apart - b.apart)
}

/** The sentence that was signed like this before, or null when nothing is close enough or two are about as close. */
export function nearest(moves: Moves, examples: Example[]): string | null {
  const best = ranked(moves, examples)
  const [first, second] = best
  const near = best.length < FEW ? NEAR_AMONG_FEW : NEAR
  return first && first.apart < near && (!second || first.apart < second.apart * CLEARLY) ? first.sentence : null
}

/** Up to three sentences that the user may have meant, for a question and never to run. */
export const closest = (moves: Moves, examples: Example[]): string[] =>
  ranked(moves, examples)
    .filter((b) => b.apart < WORTH_ASKING)
    .slice(0, 3)
    .map((b) => b.sentence)

/** For a file: one short list of numbers for each hand. */
export const packMoves = (moves: Moves): number[][][] =>
  moves.map((frame) => frame.map(({ at, shape }) => [at, ...shape].flatMap((p) => [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100])))

export const unpackMoves = (packed: number[][][]): Moves =>
  packed.map((frame) =>
    frame.map((n) => {
      const [at, ...shape] = Array.from({ length: 21 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }))
      return { at: at!, shape }
    })
  )
