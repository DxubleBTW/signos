import { expect, it, vi } from 'vitest'
import { Ledger } from './ledger'
import { CHECK_MS, watchCalls } from './watch'

function setup(left: () => Promise<number>, now = 1000) {
  const m = new Map<string, unknown>()
  const ledger = new Ledger({ get: (k) => m.get(k) as never, put: (k, v) => void m.set(k, v) }, () => now)
  for (const id of ['call_1', 'call_2']) {
    ledger.openSession('a', 4, 99, now + 100_000)
    ledger.trackCall('a', id, 600_000)
  }
  const hangUp = vi.fn(async (_id: string) => true)
  return { hangUp, ledger, run: () => watchCalls({ ledger, hangUp, left, now: () => now }) }
}

it('ends every open call once the credits are used up', async () => {
  const s = setup(async () => 0)
  expect(await s.run()).toBeNull()
  expect(s.hangUp.mock.calls.flat()).toEqual(['call_1', 'call_2'])
})
it('lets calls go on while there are credits, and looks again soon', async () => {
  const s = setup(async () => 0.5)
  expect(await s.run()).toBe(1000 + CHECK_MS)
  expect(s.hangUp).not.toHaveBeenCalled()
})
it('does not end calls because the usage could not be read once', async () => {
  const s = setup(async () => Promise.reject(new Error('x')))
  expect(await s.run()).toBe(1000 + CHECK_MS)
  expect(s.hangUp).not.toHaveBeenCalled()
})
it('ends calls at their time limit, and tries again when that fails', async () => {
  const s = setup(async () => 50, 600_000)
  s.hangUp.mockResolvedValueOnce(false)
  expect(await s.run()).toBe(600_000 + 30_000)
  expect(s.ledger.dueCalls().due).toEqual(['call_1'])
})
it('looks again at once when another call ran out of time meanwhile', async () => {
  let now = 600_000
  const m = new Map<string, unknown>()
  const ledger = new Ledger({ get: (k) => m.get(k) as never, put: (k, v) => void m.set(k, v) }, () => now)
  for (const [id, at] of [['call_1', 600_000], ['call_2', 600_100]] as const) {
    ledger.openSession('a', 4, 99, 900_000)
    ledger.trackCall('a', id, at)
  }
  const run = () => watchCalls({ ledger, hangUp: async () => ((now += 200), true), left: async () => 10, now: () => now })
  expect(await run()).toBe(600_200)
  expect(await run()).toBeNull()
  expect(ledger.openCalls()).toEqual([])
})
it('stops looking when no call is open', async () => {
  const s = setup(async () => 50)
  s.ledger.endCall('call_1')
  s.ledger.endCall('call_2')
  expect(await s.run()).toBeNull()
})
