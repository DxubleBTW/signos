import type { HandFrame } from '@realtime/hands'

/** Tells the user when the camera cannot see their hands well. */
export interface Tip {
  side: 'left' | 'right' | 'top' | null
  text: string
}

const EDGE = 0.03
const AT_EDGE_MS = 400
const NO_HANDS_MS = 4000

const side = (name: 'left' | 'right' | 'top'): Tip => ({ side: name, text: name === 'top' ? 'Your hand leaves the picture at the top.' : `Your hand leaves the picture on the ${name}.` })

/** `mirrored`: the user sees the picture flipped, so left and right change places. */
export function createCoach(mirrored: boolean): (frame: HandFrame, now: number) => Tip | null {
  let seenAt: number | null = null
  let edge: Tip['side'] = null
  let edgeSince = 0

  return ({ hands }, now) => {
    seenAt ??= now
    if (hands.length > 0) seenAt = now
    else return now - seenAt >= NO_HANDS_MS ? { side: null, text: 'SignOS cannot see your hands.' } : null

    const points = hands.flat()
    const low = points.some((p) => p.x < EDGE)
    const high = points.some((p) => p.x > 1 - EDGE)
    const at = points.some((p) => p.y < EDGE) ? 'top' : low ? (mirrored ? 'right' : 'left') : high ? (mirrored ? 'left' : 'right') : null
    if (at !== edge) {
      edge = at
      edgeSince = now
    }
    return edge && now - edgeSince >= AT_EDGE_MS ? side(edge) : null
  }
}
