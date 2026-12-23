import { describe, expect, it } from 'vitest'
import type { Point } from '@realtime/motion'
import { createPractice } from './practice'
import { bend, OPEN, UP, type Hand } from './hand.fixture'

/** Puts a hand in a 4:3 picture, about a third of its height. */
const at = (hand: Hand, x: number, y: number): Point[] => hand.map((p) => ({ x: x + (p.x * 0.12) / (4 / 3), y: y + p.y * 0.12 }))
const frame = (...hands: Point[][]) => ({ seen: hands.length, motion: 0, hands })
const open = at(OPEN, 0.5, 0.7)
const fist = at(bend(OPEN, [1, 1.3, 1.3, 1.3, 1.3]), 0.5, 0.7)
const thumbUp = at(UP, 0.5, 0.7)

function hold(practice: ReturnType<typeof createPractice>, hand: Point[], from: number, ms: number) {
  let last = practice(frame(hand), from)
  for (let t = from + 50; t <= from + ms; t += 50) last = practice(frame(hand), t)
  return last
}

describe('hand practice', () => {
  it('starts with an open hand, held for a moment', () => {
    const practice = createPractice()
    expect(practice(frame(open), 0).task).toBe('open')
    expect(hold(practice, open, 50, 900).task).toBe('corners')
  })
  it('does not take a fist or no hand for an open hand', () => {
    const practice = createPractice()
    expect(hold(practice, fist, 0, 3000).task).toBe('open')
    expect(practice(frame(), 3100).task).toBe('open')
  })
  it('forgives one frame in which the hand was missed', () => {
    const practice = createPractice()
    hold(practice, open, 0, 400)
    practice(frame(), 450)
    expect(hold(practice, open, 500, 300).task).toBe('corners')
  })
  it('remembers each corner that a fingertip reached, in any order', () => {
    const practice = createPractice()
    hold(practice, open, 0, 900)
    expect(practice(frame(at(OPEN, 0.1, 0.35)), 1000).corners).toEqual([true, false, false, false])
    expect(practice(frame(at(OPEN, 0.9, 1.1)), 1100).corners).toEqual([true, false, false, true])
    practice(frame(at(OPEN, 0.9, 0.35)), 1200)
    const last = practice(frame(at(OPEN, 0.1, 1.1)), 1300)
    expect(last.corners).toEqual([true, true, true, true])
    expect(last.task).toBe('thumb')
  })
  it('ends with a thumb held up for a second', () => {
    const practice = createPractice()
    hold(practice, open, 0, 900)
    practice(frame(at(OPEN, 0.1, 0.35), at(OPEN, 0.9, 1.1)), 1000)
    practice(frame(at(OPEN, 0.9, 0.35), at(OPEN, 0.1, 1.1)), 1100)
    expect(hold(practice, thumbUp, 1200, 500)).toMatchObject({ task: 'thumb', progress: 0.5 })
    expect(hold(practice, thumbUp, 1700, 600).task).toBe('done')
    expect(practice(frame(), 9000).task).toBe('done')
  })
})
