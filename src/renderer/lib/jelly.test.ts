import { describe, expect, it } from 'vitest'
import { createJelly, JELLY_POINTS } from './jelly'

const at = { x: 100, y: 100, r: 50 }
const none = { finger: null, solids: [] }
const run = (jelly: ReturnType<typeof createJelly>, seconds: number, touch: Parameters<typeof jelly.step>[2] = none) => {
  for (let t = 0; t < seconds; t += 1 / 60) jelly.step(1 / 60, at, touch)
}
const size = (jelly: ReturnType<typeof createJelly>, angle: number) => {
  const p = jelly.edge([])[Math.round(angle * JELLY_POINTS)]!
  return Math.hypot(p.x - at.x, p.y - at.y)
}

describe('jelly', () => {
  it('comes to rest by itself, near its own size', () => {
    const jelly = createJelly(3)
    run(jelly, 14)
    expect(jelly.resting()).toBe(true)
    for (const p of jelly.edge([])) expect(Math.abs(Math.hypot(p.x - 100, p.y - 100) - 50)).toBeLessThan(16)
  })

  it('is dented by a finger from outside and stretches toward one inside', () => {
    const [free, dented, stretched] = [createJelly(3), createJelly(3), createJelly(3)]
    run(free, 2)
    run(dented, 2, { finger: { x: 165, y: 100 }, solids: [] })
    run(stretched, 2, { finger: { x: 135, y: 100 }, solids: [] })
    expect(size(dented, 0)).toBeLessThan(size(free, 0) - 2)
    expect(size(stretched, 0)).toBeGreaterThan(size(free, 0) + 2)
  })

  it('wobbles after a slap on it and ignores one beside it', () => {
    const jelly = createJelly(3)
    run(jelly, 14)
    expect(jelly.slap(300, 300)).toBe(false)
    expect(jelly.resting()).toBe(true)
    expect(jelly.slap(110, 90)).toBe(true)
    expect(jelly.resting()).toBe(false)
  })

  it('stays finite after a hard throw', () => {
    const jelly = createJelly(3)
    run(jelly, 1)
    jelly.shove(5000, -5000)
    run(jelly, 20)
    expect(jelly.resting()).toBe(true)
    expect(jelly.edge([]).every((p) => Number.isFinite(p.x + p.y))).toBe(true)
  })

  it('never goes behind text', () => {
    const jelly = createJelly(3)
    run(jelly, 1)
    const text = { x: 60, y: 110, w: 80, h: 200 }
    for (const p of jelly.edge([text])) if (p.x > 60 && p.x < 140) expect(p.y).toBeLessThanOrEqual(110)
  })
})
