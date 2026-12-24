import { afterEach, expect, it, vi } from 'vitest'
import { onFrame } from '../../src/thread/frame'

afterEach(() => vi.unstubAllGlobals())

it('time never runs backwards, also when a frame began before the loop did', () => {
  let next: (now: number) => void = () => undefined
  vi.stubGlobal('requestAnimationFrame', (f: typeof next) => ((next = f), 1))
  vi.stubGlobal('performance', { now: () => 1000 })
  const steps: number[] = []
  const stop = onFrame((_, dt) => steps.push(dt))
  next(988)
  next(1004)
  next(9000)
  stop()
  next(9016)
  expect(steps).toEqual([0, 0.016, 0.05])
})
