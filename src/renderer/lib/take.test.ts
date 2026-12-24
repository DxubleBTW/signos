import { expect, it } from 'vitest'
import { createTake } from './take'

const hand = (x: number) => Array.from({ length: 21 }, () => ({ x, y: 0.5 }))
const moving = (x: number) => ({ seen: 1, motion: 3, hands: [hand(x)] })
const still = { seen: 1, motion: 0.1, hands: [hand(0.5)] }
const none = { seen: 0, motion: 0, hands: [] }

/** Shows frames 50 ms apart and returns every state it went through. */
function show(take: ReturnType<typeof createTake>, frames: Parameters<ReturnType<typeof createTake>>[0][], from = 0) {
  return frames.map((f, i) => take(f, from + i * 50))
}
const times = <T,>(n: number, x: T): T[] => Array.from({ length: n }, () => x)

it('takes one sentence, from the first movement until the hands go down', () => {
  const states = show(createTake(), [...times(10, none), ...times(20, moving(0.3)), ...times(30, none)])
  expect(states[9]!.is).toBe('waiting')
  expect(states[25]!.is).toBe('signing')
  const done = states.find((s) => s.is === 'done')!
  expect(done.hands!.filter((f) => f.length)).toHaveLength(20)
})
it('ends when the hands stay still, but not at a short hold', () => {
  const take = createTake()
  const states = show(take, [...times(20, moving(0.3)), ...times(16, still), ...times(10, moving(0.4)), ...times(40, still)])
  expect(states.findIndex((s) => s.is === 'done')).toBeGreaterThan(46)
})
it('a twitch is not a sentence', () => {
  const states = show(createTake(), [...times(3, moving(0.3)), ...times(40, none)])
  expect(states.some((s) => s.is !== 'waiting')).toBe(false)
})
it('starts again after it is done, and gives up on endless movement', () => {
  const take = createTake()
  show(take, [...times(20, moving(0.3)), ...times(30, none)])
  const again = show(take, [...times(20, moving(0.6)), ...times(30, none)], 5000)
  expect(again.filter((s) => s.is === 'done')).toHaveLength(1)
  expect(again.find((s) => s.is === 'done')!.hands!.find((f) => f.length)![0]![0]!.x).toBe(0.6)
  expect(show(createTake(), times(500, moving(0.5))).some((s) => s.is === 'done')).toBe(true)
})
