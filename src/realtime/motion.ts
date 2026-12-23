/** Hand positions from the tracker. Both axes use the same unit, so a slanted hand keeps its size. */
export interface Point {
  x: number
  y: number
}

const WRIST = 0
const MIDDLE_KNUCKLE = 9
/** How quickly the measure follows a change. Hides the tracker's jitter. */
const SMOOTH_MS = 120
/** A hand further away than this, in hand lengths, is another hand. */
const SAME_HAND = 3

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/** Measures the fastest hand, fingers included, in hand lengths per second. */
export function createMotion(): (hands: Point[][], now: number) => number {
  let before: Point[][] = []
  let at = 0
  let speed = 0

  return (hands, now) => {
    const seconds = (now - at) / 1000
    let fastest = 0
    if (seconds > 0)
      for (const hand of hands) {
        const size = apart(hand[WRIST]!, hand[MIDDLE_KNUCKLE]!)
        const same = before.reduce<Point[] | null>((best, h) => (!best || apart(h[WRIST]!, hand[WRIST]!) < apart(best[WRIST]!, hand[WRIST]!) ? h : best), null)
        if (!same || size === 0 || apart(same[WRIST]!, hand[WRIST]!) > size * SAME_HAND) continue
        const moved = hand.reduce((sum, p, i) => sum + apart(p, same[i]!), 0) / hand.length
        fastest = Math.max(fastest, moved / size / seconds)
      }
    speed = hands.length === 0 ? 0 : speed + (fastest - speed) * (1 - Math.exp((-seconds * 1000) / SMOOTH_MS))
    before = hands
    at = now
    return speed
  }
}
