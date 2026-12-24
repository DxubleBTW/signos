import { describe, expect, it } from 'vitest'
import { crossings, findLoop, fit, knot, route, type Point } from '../../src/thread/shape'
import { LENGTH, restOf, SCENES, shotAt } from '../../src/thread/plan'
import { LOOP } from '../../src/thread/yours'

const circle = (r: number, turns: number, n = 60): Point[] => Array.from({ length: n }, (_, i) => ({ x: 300 + Math.cos((i / (n - 1)) * turns * 6.283) * r, y: 300 + Math.sin((i / (n - 1)) * turns * 6.283) * r }))

describe('a loop opens the page', () => {
  it('finds a rough circle, drawn either way', () => {
    expect(findLoop(circle(80, 1))?.r).toBeCloseTo(80, -1)
    expect(findLoop(circle(80, -1))).not.toBeNull()
  })
  it('is not fooled by a line, half a circle, or a mouse that wiggles', () => {
    expect(findLoop(Array.from({ length: 60 }, (_, i) => ({ x: i * 10, y: 100 })))).toBeNull()
    expect(findLoop(circle(120, 0.5))).toBeNull()
    expect(findLoop(Array.from({ length: 60 }, (_, i) => ({ x: 300 + (i % 2) * 60, y: 200 + i * 6 })), true)).toBeNull()
  })
})
describe('the ribbon', () => {
  it('is one line with even steps', () => {
    const { points } = route([{ x: 0, y: 0, w: 50 }, { x: 400, y: 0, r: 60, w: 50 }, { x: 400, y: 500, w: 20 }])
    for (let i = 1; i < points.length; i++) expect(Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y)).toBeCloseTo(10, 0)
  })
  it('ties a real knot: three crossings, over and under in turn, and none when loose', () => {
    const [a, b] = [{ x: 1000, y: 300 }, { x: 0, y: 300 }]
    expect(crossings(knot(a, b, 90, 1, 140), (n) => n % 2 === 0)).toHaveLength(3)
    expect(crossings(knot(a, b, 90, 0, 140))).toHaveLength(0)
  })
  it('fits any drawing into a box', () => {
    const f = fit(LOOP, { x: 10, y: 20, w: 200, h: 80 })
    expect(Math.min(...f.map((p) => p.x))).toBeCloseTo(10)
    expect(Math.max(...f.map((p) => p.y))).toBeCloseTo(100)
  })
})
it('the camera rests on every scene in order', () => {
  SCENES.forEach((_, i) => {
    const [from, to] = restOf(i)
    expect(to).toBeGreaterThan(from)
    expect(shotAt((from + to) / 2).scene).toBe(i)
  })
  expect(restOf(SCENES.length - 1)[1]).toBeCloseTo(LENGTH)
})
