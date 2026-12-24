import { describe, expect, it } from 'vitest'
import { closest, movesApart, movesOf, nearest, type Example, type Frame, type Hand } from './moves'

/** A hand with its fingers in a shape that `kind` picks, `size` large, with the wrist at x, y. */
const hand = (x: number, y: number, kind = 1, size = 0.1): Hand =>
  Array.from({ length: 21 }, (_, i) => (i === 0 ? { x, y } : i === 9 ? { x, y: y - size } : { x: x + (size * Math.sin(i * kind)) / 2, y: y - (size * (i % 5)) / 4 }))

/** One sentence: a path of the wrist, as a function of 0 to 1. */
const sign = (path: (t: number) => [number, number], { frames = 40, kind = 1, size = 0.1, x = 0, y = 0 } = {}): Frame[] =>
  Array.from({ length: frames }, (_, i) => {
    const [px, py] = path(i / (frames - 1))
    return [hand(x + px, y + py, kind, size)]
  })
const circle = (t: number): [number, number] => [0.5 + 0.15 * Math.cos(6.28 * t), 0.5 + 0.2 * Math.sin(6.28 * t)]
const line = (t: number): [number, number] => [0.2 + 0.6 * t, 0.5]
const moves = (frames: Frame[]) => movesOf(frames)!

describe('movesOf', () => {
  it('has nothing to compare without hands, or with too few frames', () => {
    expect(movesOf([])).toBeNull()
    expect(movesOf(Array.from({ length: 30 }, () => []))).toBeNull()
    expect(movesOf(sign(line, { frames: 3 }))).toBeNull()
  })
  it('leaves out the rest before and after the signing', () => {
    const still = Array.from({ length: 20 }, () => [hand(...line(0))])
    const down: Frame[] = Array.from({ length: 20 }, () => [])
    expect(moves([...still, ...sign(line), ...down]).length).toBeLessThan(45)
  })
  it('ignores a hand that is not 21 points', () => {
    expect(movesOf(sign(line).map((f) => [f[0]!.slice(0, 5)]))).toBeNull()
  })
})

describe('movesApart', () => {
  it('is 0 for the same moves', () => {
    expect(movesApart(moves(sign(circle)), moves(sign(circle)))).toBeCloseTo(0)
  })
  it('hardly minds place, size and speed', () => {
    const other = moves(sign((t) => [0.5 + 0.7 * (circle(t)[0] - 0.5), 0.5 + 0.7 * (circle(t)[1] - 0.5)], { x: 0.1, y: -0.1, size: 0.07, frames: 55 }))
    expect(movesApart(moves(sign(circle)), other)).toBeLessThan(0.2)
  })
  it('tells a circle from a line, and one hand shape from another', () => {
    expect(movesApart(moves(sign(circle)), moves(sign(line)))).toBeGreaterThan(0.6)
    expect(movesApart(moves(sign(line)), moves(sign(line, { kind: 2 })))).toBeGreaterThan(0.2)
  })
  it('does not compare a sentence with one that is more than twice as long', () => {
    expect(movesApart(moves(sign(circle, { frames: 20 })), moves(sign(circle, { frames: 80 })))).toBe(Infinity)
  })
})

describe('nearest', () => {
  const known: Example[] = [
    { sentence: 'Open Notepad.', moves: moves(sign(circle)) },
    { sentence: 'Scroll down.', moves: moves(sign(line)) }
  ]
  it('finds the sentence that was signed like this before', () => {
    expect(nearest(moves(sign(circle, { x: 0.05, frames: 44 })), known)).toBe('Open Notepad.')
  })
  it('says nothing about moves it was not shown', () => {
    expect(nearest(moves(sign((t) => [0.5, 0.2 + 0.6 * t], { kind: 3 })), known)).toBeNull()
    expect(nearest(moves(sign(circle)), [])).toBeNull()
  })
  it('says nothing when two sentences are equally close', () => {
    const example = (sentence: string, frames: number): Example => ({ sentence, moves: moves(sign(circle, { frames, size: 0.09 })) })
    expect(nearest(moves(sign(circle)), [example('Open Notepad.', 50), example('Close Notepad.', 51)])).toBeNull()
  })
  it('accepts a rougher match only when there are enough other sentences to compare with', () => {
    const rough = moves(sign((t) => [0.5 + 0.18 * Math.cos(6.28 * t), 0.5 + 0.2 * Math.sin(6.28 * t)], { kind: 1.25 }))
    const apart = movesApart(rough, known[0]!.moves)
    expect(apart).toBeGreaterThan(0.65)
    expect(apart).toBeLessThan(0.9)
    expect(nearest(rough, known)).toBeNull()
    const others = [1, 2, 3, 4].map((n): Example => ({ sentence: `Other ${n}`, moves: moves(sign((t) => [0.2 * n, 0.1 + 0.8 * t], { kind: 3 })) }))
    expect(nearest(rough, [...known, ...others])).toBe('Open Notepad.')
  })
  it('two examples of one sentence do not count as two sentences', () => {
    expect(nearest(moves(sign(circle)), [known[0]!, { sentence: 'Open Notepad.', moves: moves(sign(circle, { x: 0.01 })) }])).toBe('Open Notepad.')
  })
})

describe('closest', () => {
  const sentence = (name: string, path: (t: number) => [number, number], kind = 1): Example => ({ sentence: name, moves: moves(sign(path, { kind })) })
  const known = [sentence('Scroll down.', line), sentence('Open Notepad.', circle), sentence('Open Notepad.', circle, 1.1), sentence('Far away.', (t) => [0.5, 0.2 + 0.6 * t], 3)]
  it('lists the most similar sentences first, each one once, and leaves out the ones that are nothing like it', () => {
    expect(closest(moves(sign(circle)), known)[0]).toBe('Open Notepad.')
    expect(closest(moves(sign(circle)), known)).not.toContain('Far away.')
    expect(closest(moves(sign(circle)), [known[1]!, known[2]!])).toEqual(['Open Notepad.'])
  })
  it('lists at most three', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((name) => sentence(name, circle))
    expect(closest(moves(sign(circle)), many)).toHaveLength(3)
  })
})

it('compares a long sentence with a full library quickly', () => {
  const long = moves(Array.from({ length: 600 }, (_, i) => [0, 1].map((h) => hand(0.2 + 0.4 * h + 0.08 * Math.sin(i / 5), 0.4 + 0.05 * Math.cos(i / 7)))))
  const examples = Array.from({ length: 346 }, (_, i): Example => ({ sentence: String(i), moves: long }))
  const start = performance.now()
  nearest(long, examples)
  expect(performance.now() - start).toBeLessThan(1500)
}, 200_000)
