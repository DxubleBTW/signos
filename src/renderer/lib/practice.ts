import { square, type HandFrame } from '@realtime/hands'
import type { Point } from '@realtime/motion'
import { createHold, thumb } from '@realtime/thumb'
import { TIPS } from './hand'

/** A short practice with the camera: show an open hand, reach the four corners of the picture, hold a thumb up. */
export type Task = 'open' | 'corners' | 'thumb' | 'done'

export interface Practice {
  task: Task
  /** From 0 to 1, for the tasks that are held. */
  progress: number
  /** Top left, top right, bottom left, bottom right, as the camera sees them. */
  corners: [boolean, boolean, boolean, boolean]
}

const OPEN_MS = 700
const FORGIVE_MS = 150
/** How far a corner reaches, as a part of the picture. */
export const CORNER = 0.22

function isOpen(hand: Point[]): boolean {
  const from = (i: number) => Math.hypot(hand[i]!.x - hand[0]!.x, hand[i]!.y - hand[0]!.y)
  return [8, 12, 16, 20].every((tip) => from(tip) > from(tip - 2) * 1.1)
}

export function createPractice(): (frame: HandFrame, now: number) => Practice {
  let task: Task = 'open'
  let openSince: number | null = null
  let openSeen = 0
  const corners: Practice['corners'] = [false, false, false, false]
  const hold = createHold()

  return ({ hands }, now) => {
    let progress = 0
    // Watches from the start, because a thumb only counts after a moment without one.
    const held = hold(hands.some((h) => thumb(square(h)) === 'up') ? 'up' : null, now)
    if (task === 'open') {
      const open = hands.some((h) => isOpen(square(h)))
      if (open) openSeen = now
      else if (now - openSeen > FORGIVE_MS) openSince = null
      if (open || openSince !== null) {
        openSince ??= now
        progress = Math.min(1, (now - openSince) / OPEN_MS)
        if (progress === 1) task = 'corners'
      }
    } else if (task === 'corners') {
      for (const { x, y } of hands.flatMap((h) => TIPS.map((i) => h[i]!))) {
        const [left, right, top, bottom] = [x < CORNER, x > 1 - CORNER, y < CORNER, y > 1 - CORNER]
        if (top && left) corners[0] = true
        if (top && right) corners[1] = true
        if (bottom && left) corners[2] = true
        if (bottom && right) corners[3] = true
      }
      if (corners.every(Boolean)) task = 'thumb'
    } else if (task === 'thumb') {
      progress = held.progress
      if (held.done) task = 'done'
    }
    return { task, progress, corners: [...corners] }
  }
}
