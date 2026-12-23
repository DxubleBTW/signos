import type { Point } from './motion'

/** Thumbs up and thumbs down, as a way to answer Yes or No. A plain gesture, not a sign: it is worked out on this PC. */
export type Answer = 'up' | 'down'

const FINGERS = [
  [6, 8],
  [10, 12],
  [14, 16],
  [18, 20]
] as const
/** How far the thumb may lean from straight up or down. */
const LEAN = Math.cos((50 * Math.PI) / 180)

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Points must use the same unit on both axes. */
export function thumb(hand: Point[]): Answer | null {
  const at = (i: number) => hand[i]!
  const palm = apart(at(0), at(9))
  const folded = FINGERS.every(([middle, tip]) => apart(at(tip), at(0)) < apart(at(middle), at(0)) * 1.05)
  const length = apart(at(2), at(4))
  if (!folded || palm === 0 || length < palm * 0.4) return null
  const rise = (at(2).y - at(4).y) / length
  if (Math.abs(rise) < LEAN) return null
  // The tip has to stand clear of the whole hand, or a fist would count.
  const others = hand.filter((_, i) => i < 1 || i > 4).map((p) => p.y)
  const clear = palm * 0.35
  if (rise > 0) return at(4).y < Math.min(...others) - clear ? 'up' : null
  return at(4).y > Math.max(...others) + clear ? 'down' : null
}

const HOLD_MS = 1000
const FORGIVE_MS = 150

export interface Held {
  answer: Answer | null
  /** From 0 to 1. */
  progress: number
  /** True once, when the thumb was held long enough. */
  done: boolean
}

/** Turns a thumb that is held for a second into one answer. */
export function createHold(): (answer: Answer | null, now: number) => Held {
  let held: Answer | null = null
  let since = 0
  let seen = 0
  let answered = false

  return (answer, now) => {
    if (answer !== null && answer === held) seen = now
    else if (answer !== null || now - seen > FORGIVE_MS) {
      held = answer
      since = seen = now
      answered = false
    }
    if (held === null) return { answer: null, progress: 0, done: false }
    const progress = Math.min(1, (now - since) / HOLD_MS)
    const done = progress === 1 && !answered
    if (done) answered = true
    return { answer: held, progress, done }
  }
}
