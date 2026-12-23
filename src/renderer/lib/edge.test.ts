import { describe, expect, it } from 'vitest'
import { createEdge, EDGE_POINTS, type Mood } from './edge'

const box = { w: 320, h: 240 }
const run = (mood: Mood, seconds: number, hands: { x: number; y: number }[][] = [], after?: (e: ReturnType<typeof createEdge>) => void) => {
  const edge = createEdge()
  let offsets: number[] = []
  for (let t = 0; t < seconds; t += 1 / 60) {
    if (hands.length) edge.see(hands[Math.floor(t * 20) % hands.length]!, t * 1000)
    offsets = edge.step(1 / 60, mood, box)
  }
  after?.(edge)
  return offsets
}
/** Point 0 is the middle of the top. They go around clockwise. */
const side = (o: number[], from: number, to: number) => Math.max(...o.slice(Math.round(from * EDGE_POINTS), Math.round(to * EDGE_POINTS)))

describe('the edge around the picture', () => {
  it('stays thin when no hand moves', () => {
    expect(Math.max(...run('wait', 3))).toBeLessThan(9)
  })

  it('swells next to the hand that moves', () => {
    const wave = [0.2, 0.5, 0.8, 0.5].map((y) => [{ x: 0.95, y }])
    const o = run('sign', 2, wave)
    expect(side(o, 0.15, 0.35)).toBeGreaterThan(side(o, 0.65, 0.85) + 3)
  })

  it('does not swell for a hand that is held still', () => {
    expect(Math.max(...run('wait', 3, [[{ x: 0.95, y: 0.5 }]]))).toBeLessThan(9)
  })

  it('sends one bump around while SignOS works', () => {
    const a = run('work', 1)
    const b = run('work', 1.4)
    expect(a.indexOf(Math.max(...a))).not.toBe(b.indexOf(Math.max(...b)))
  })

  it('never grows past the room it has', () => {
    const wild = Array.from({ length: 9 }, (_, i) => [{ x: i % 2, y: (i * 0.37) % 1 }, { x: 1 - (i % 2), y: 0.5 }])
    expect(Math.max(...run('sign', 3, wild))).toBeLessThanOrEqual(18)
  })
})
