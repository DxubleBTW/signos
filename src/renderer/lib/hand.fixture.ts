import type { Point } from '@realtime/motion'

/** Hand poses for the tests. */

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
