import type { HandFrame } from '@realtime/hands'
import { STILL } from '@realtime/turns'
import type { HandPoints } from '@shared/media'

/** Finds one signed sentence in the camera picture by the hands alone, for teaching. */
export interface Take {
  is: 'waiting' | 'signing' | 'done'
  /** With `done`: how the hands moved. */
  hands?: HandPoints[]
}

const STARTS_MS = 250
const LEAD_IN_MS = 400
const HANDS_DOWN_MS = 800
const HANDS_HELD_MS = 1300
const LONGEST_MS = 20_000

export function createTake(): (frame: HandFrame, now: number) => Take {
  let kept: { at: number; hands: HandPoints }[] = []
  let movingFrom: number | null = null
  let startedAt: number | null = null
  let lastSeen = 0
  let lastMoved = 0

  return ({ seen, motion, hands }, now) => {
    if (seen > 0) lastSeen = now
    if (seen > 0 && motion > STILL) {
      lastMoved = now
      movingFrom ??= now
    } else if (now - lastMoved > STARTS_MS) movingFrom = null
    kept.push({ at: now, hands })

    if (startedAt === null) {
      kept = kept.filter((f) => now - f.at <= LEAD_IN_MS + STARTS_MS)
      if (movingFrom === null || lastMoved - movingFrom < STARTS_MS) return { is: 'waiting' }
      startedAt = now
      return { is: 'signing' }
    }
    if (now - lastSeen < HANDS_DOWN_MS && now - lastMoved < HANDS_HELD_MS && now - startedAt < LONGEST_MS) return { is: 'signing' }
    const all = kept.map((f) => f.hands)
    kept = []
    startedAt = null
    movingFrom = null
    return { is: 'done', hands: all }
  }
}
