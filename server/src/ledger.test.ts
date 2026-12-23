import { describe, expect, it } from 'vitest'
import { Ledger, type Store } from './ledger'

function memory(): Store {
  const m = new Map<string, unknown>()
  return { get: <T>(k: string) => m.get(k) as T | undefined, put: (k, v) => void m.set(k, v) }
}
const at = (iso: string) => () => Date.parse(iso)

describe('Ledger', () => {
  it('counts a day of use per code and stops at the limit', () => {
    const l = new Ledger(memory(), at('2026-12-24T10:00:00Z'))
    expect(l.use('judge', 'session', { perCode: 2, total: 10 })).toEqual({ ok: true, left: 1 })
    expect(l.use('judge', 'session', { perCode: 2, total: 10 })).toEqual({ ok: true, left: 0 })
    expect(l.use('judge', 'session', { perCode: 2, total: 10 })).toEqual({ ok: false, left: 0 })
    expect(l.use('other', 'session', { perCode: 2, total: 10 }).ok).toBe(true)
  })
  it('stops all codes at the total limit', () => {
    const l = new Ledger(memory(), at('2026-12-24T10:00:00Z'))
    l.use('a', 'session', { perCode: 5, total: 2 })
    l.use('b', 'session', { perCode: 5, total: 2 })
    expect(l.use('c', 'session', { perCode: 5, total: 2 }).ok).toBe(false)
  })
  it('starts again the next day', () => {
    const store = memory()
    new Ledger(store, at('2026-12-24T23:59:00Z')).use('a', 'session', { perCode: 1, total: 9 })
    expect(new Ledger(store, at('2026-12-25T00:01:00Z')).use('a', 'session', { perCode: 1, total: 9 }).ok).toBe(true)
  })
  it('blocks an address after too many wrong codes, then lets it try again', () => {
    const store = memory()
    const l = new Ledger(store, at('2026-12-24T10:00:00Z'))
    for (let i = 0; i < 10; i++) l.wrongCode('1.2.3.4')
    expect(l.blocked('1.2.3.4')).toBe(true)
    expect(l.blocked('5.6.7.8')).toBe(false)
    expect(new Ledger(store, at('2026-12-24T10:16:00Z')).blocked('1.2.3.4')).toBe(false)
  })
  it('never lets reserved Claude spending pass the cap, across days', () => {
    const store = memory()
    const l = new Ledger(store, at('2026-12-24T10:00:00Z'))
    expect(l.reserve(300, 1000)).toBe(true)
    l.settle(300, 100)
    expect(l.spent()).toBe(100)
    expect(new Ledger(store, at('2026-12-30T10:00:00Z')).reserve(901, 1000)).toBe(false)
  })
  it('says when a wrong code uses up the last try, so parallel guesses are refused', () => {
    const l = new Ledger(memory(), at('2026-12-24T10:00:00Z'))
    const refused = Array.from({ length: 12 }, () => l.wrongCode('1.2.3.4'))
    expect(refused.filter((r) => !r)).toHaveLength(10)
  })

  describe('sessions', () => {
    const START = 1_000_000
    const END = START + 660_000
    it('holds credit for every open session, so two at once cannot both take the last of it', () => {
      const l = new Ledger(memory(), () => START)
      expect(l.openSession('a', 15, 30, END)).toBe(true)
      expect(l.openSession('b', 15, 30, END)).toBe(true)
      expect(l.openSession('a', 15, 30, END)).toBe(false)
    })
    it('gives the credit back when the call ends, or when its time is over', () => {
      const store = memory()
      const l = new Ledger(store, () => START)
      l.openSession('a', 15, 15, END)
      expect(l.trackCall('a', 'call_1', END)).toBe(true)
      l.endCall('call_1')
      expect(l.openSession('a', 15, 15, END)).toBe(true)
      expect(l.openSession('a', 15, 15, END)).toBe(false)
      expect(new Ledger(store, () => END + 1).openSession('a', 15, 15, END * 2)).toBe(true)
    })
    it('never moves the deadline of a call, and never lets another code claim it', () => {
      const store = memory()
      const l = new Ledger(store, () => START)
      l.openSession('a', 15, 99, END)
      l.openSession('b', 15, 99, END)
      l.trackCall('a', 'call_1', 5_000_000)
      expect(l.trackCall('a', 'call_1', 9_000_000)).toBe(true)
      expect(l.trackCall('b', 'call_1', 9_000_000)).toBe(false)
      expect(l.ownsCall('b', 'call_1')).toBe(false)
      expect(new Ledger(store, () => 5_000_001).dueCalls().due).toEqual(['call_1'])
    })
    it('tracks no more calls than a code has sessions', () => {
      const l = new Ledger(memory(), () => START)
      expect(l.trackCall('a', 'call_1', END)).toBe(false)
      l.openSession('a', 15, 99, END)
      expect(l.trackCall('a', 'call_1', END)).toBe(true)
      expect(l.trackCall('a', 'call_2', END)).toBe(false)
    })
    it('keeps an overdue call until it is really over', () => {
      const store = memory()
      const early = new Ledger(store, () => START)
      early.openSession('a', 15, 99, END)
      early.trackCall('a', 'call_1', END)
      expect(early.dueCalls()).toEqual({ due: [], next: END })
      const late = new Ledger(store, () => END + 1)
      expect(late.dueCalls().due).toEqual(['call_1'])
      expect(late.dueCalls().due).toEqual(['call_1'])
      late.endCall('call_1')
      expect(late.dueCalls()).toEqual({ due: [], next: null })
    })
  })

  it('remembers which code a recording belongs to', () => {
    const l = new Ledger(memory(), at('2026-12-24T10:00:00Z'))
    l.own('a', 'slrtx_1')
    expect(l.owns('a', 'slrtx_1')).toBe(true)
    expect(l.owns('b', 'slrtx_1')).toBe(false)
  })
})

it('ending the second call does not retain its longer hold after the first expires', () => {
  let now = 0
  const l = new Ledger(memory(), () => now)
  l.openSession('a', 4, 8, 660000)
  now = 30000
  l.openSession('a', 4, 8, 690000)
  l.trackCall('a', 'first', 630000)
  l.trackCall('a', 'second', 630000)
  l.endCall('second')
  now = 660001
  expect(l.openSession('b', 4, 4, 1300000)).toBe(true)
})
