import { describe, expect, it } from 'vitest'
import { createMotion, type Point } from './motion'

/** A hand of 21 points. The palm is `size` long and starts at x, y. */
function hand(x: number, y: number, size = 0.1, fingers = 0): Point[] {
  return Array.from({ length: 21 }, (_, i) => (i === 0 ? { x, y } : { x: x + (i % 4) * 0.01 + (i > 4 ? fingers : 0), y: y - (i === 9 ? size : size * 0.5) }))
}
const measure = (frames: Point[][][], ms = 50) => {
  const motion = createMotion()
  return frames.map((hands, i) => motion(hands, i * ms))
}

describe('how fast the hands move', () => {
  it('is zero for hands that stay in place, and for no hands', () => {
    expect(measure([[hand(0.5, 0.5)], [hand(0.5, 0.5)], []])).toEqual([0, 0, 0])
  })
  it('is measured in hand lengths per second, so distance from the camera does not matter', () => {
    const near = measure(Array.from({ length: 20 }, (_, i) => [hand(0.2 + i * 0.01, 0.5, 0.2)])).at(-1)!
    const far = measure(Array.from({ length: 20 }, (_, i) => [hand(0.2 + i * 0.005, 0.5, 0.1)])).at(-1)!
    expect(near).toBeCloseTo(1, 1)
    expect(far).toBeCloseTo(near, 1)
  })
  it('counts fingers that move while the wrist stays, as in fingerspelling', () => {
    const speeds = measure(Array.from({ length: 20 }, (_, i) => [hand(0.5, 0.5, 0.1, i % 2 ? 0.02 : 0)]))
    expect(speeds.at(-1)).toBeGreaterThan(1)
  })
  it('does not see movement when two hands are listed in another order', () => {
    const a = hand(0.2, 0.5)
    const b = hand(0.8, 0.5)
    expect(measure([[a, b], [b, a], [a, b]]).at(-1)).toBe(0)
  })
  it('reports the fastest hand', () => {
    const still = hand(0.8, 0.5)
    expect(measure(Array.from({ length: 20 }, (_, i) => [still, hand(0.2 + i * 0.01, 0.5)])).at(-1)).toBeGreaterThan(1.5)
  })
  it('a hand that comes into view does not count as a jump', () => {
    expect(measure([[hand(0.2, 0.5)], [hand(0.2, 0.5), hand(0.8, 0.5)]]).at(-1)).toBe(0)
  })
  it('small noise from the tracker stays under the limit for a still hand', () => {
    let seed = 7
    const noise = () => (((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.002)
    const speeds = measure(Array.from({ length: 60 }, () => [hand(0.5, 0.5).map((p) => ({ x: p.x + noise(), y: p.y + noise() }))]), 66)
    expect(Math.max(...speeds)).toBeLessThan(0.7)
  })
})
