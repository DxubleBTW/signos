import { expect, it, vi } from 'vitest'
import type { HandPoints } from '@shared/media'
import { createKnown, readExamples, writeExamples } from './examples'

const sign = (x: (t: number) => number, y: (t: number) => number): HandPoints[] =>
  Array.from({ length: 40 }, (_, i) => [Array.from({ length: 21 }, (_, p) => ({ x: x(i / 39) + (p === 9 ? 0 : Math.sin(p) / 20), y: y(i / 39) - (p === 9 ? 0.1 : (p % 5) / 40) }))])
const line = sign((t) => 0.2 + 0.6 * t, () => 0.5)

it('needs no disk: it says what to keep, and reads it back', () => {
  const save = vi.fn()
  const known = createKnown({ builtIn: [], mine: [], save })
  expect(known.match(line)).toBeNull()
  expect(known.learn('Scroll down', line)).toBe(true)
  expect(known.match(line)).toBe('Scroll down')
  const kept = JSON.parse(JSON.stringify(writeExamples(save.mock.lastCall![0])))
  expect(createKnown({ builtIn: readExamples(kept), mine: [], save }).match(line)).toBe('Scroll down')
})
it('takes nothing from a file that is not a list of examples', () => {
  for (const bad of [null, {}, [{ sentence: 'x' }], [{ sentence: 'x', moves: [[[1, 2]]] }]]) expect(readExamples(bad)).toEqual([])
})
