import { expect, it } from 'vitest'
import type { HandFrame } from '@realtime/hands'
import { createCoach } from './coach'

const at = (x: number, y: number): HandFrame => ({ seen: 1, motion: 1, hands: [Array.from({ length: 21 }, () => ({ x, y }))] })
const NONE: HandFrame = { seen: 0, motion: 0, hands: [] }
const run = (frame: HandFrame, ms: number, mirrored = true, coach = createCoach(mirrored)) => {
  let tip = null
  for (let t = 0; t <= ms; t += 50) tip = coach(frame, t)
  return tip
}

it('says nothing while the hands are in the picture', () => expect(run(at(0.5, 0.5), 5000)).toBeNull())
it('says so when no hands were seen for a while, not at once', () => {
  expect(run(NONE, 2000)).toBeNull()
  expect(run(NONE, 6000)).toEqual({ side: null, text: 'SignOS cannot see your hands.' })
})
it('names the side the user sees, which is flipped for a mirrored camera', () => {
  expect(run(at(0.01, 0.5), 600)?.side).toBe('right')
  expect(run(at(0.99, 0.5), 600)?.side).toBe('left')
  expect(run(at(0.01, 0.5), 600, false)?.side).toBe('left')
  expect(run(at(0.5, 0.01), 600)?.side).toBe('top')
})
it('does not complain about the bottom, where resting hands are', () => expect(run(at(0.5, 0.99), 5000)).toBeNull())
it('ignores a hand that only passes the edge', () => expect(run(at(0.01, 0.5), 200)).toBeNull())
