import { describe, expect, it } from 'vitest'
import { createPit, type World } from './pit'

const world: World = { w: 400, h: 240, bodies: [], solids: [] }
const run = (pit: ReturnType<typeof createPit>, w: World, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) pit.step(1 / 60, w)
}

describe('ball pit', () => {
  it('drops the balls and lets them come to rest inside the box', () => {
    const pit = createPit(12, 1)
    run(pit, world, 8)
    expect(pit.balls).toHaveLength(12)
    for (const b of pit.balls) {
      expect(b.x).toBeGreaterThanOrEqual(b.r - 1)
      expect(b.x).toBeLessThanOrEqual(world.w - b.r + 1)
      expect(b.y).toBeLessThanOrEqual(world.h - b.r + 1)
    }
    expect(pit.resting()).toBe(true)
  })

  it('keeps balls out of the text', () => {
    const solid = { x: 0, y: 140, w: 180, h: 100 }
    const pit = createPit(12, 2)
    run(pit, { ...world, solids: [solid] }, 8)
    const inside = pit.balls.filter((b) => b.x < solid.w && b.y > solid.y)
    expect(inside).toHaveLength(0)
  })

  it('wakes up when a hand moves into it', () => {
    const pit = createPit(12, 3)
    run(pit, world, 8)
    const b = pit.balls[0]!
    const before = b.x
    run(pit, { ...world, bodies: [{ x: b.x - 4, y: b.y, r: 40 }] }, 0.5)
    expect(b.x).toBeGreaterThan(before)
  })

  it('pops the ball under a point and drops a new one from above', () => {
    const pit = createPit(12, 4)
    run(pit, world, 8)
    const { x, y } = pit.balls[0]!
    expect(pit.pop(x, y)).not.toBeNull()
    expect(pit.balls).toHaveLength(12)
    expect(pit.balls.some((b) => b.y < 0)).toBe(true)
    expect(pit.pop(-500, -500)).toBeNull()
  })

  it('moves the balls when the window is dragged', () => {
    const pit = createPit(12, 5)
    run(pit, world, 8)
    pit.shove(300, 0)
    expect(pit.resting()).toBe(false)
  })
})
