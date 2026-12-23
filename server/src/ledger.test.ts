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
  it('hands out each overdue call once', () => {
    const store = memory()
    new Ledger(store, () => 1000).trackCall('call_a', 5000)
    expect(new Ledger(store, () => 4000).dueCalls()).toEqual({ due: [], next: 5000 })
    expect(new Ledger(store, () => 6000).dueCalls()).toEqual({ due: ['call_a'], next: null })
    expect(new Ledger(store, () => 6001).dueCalls()).toEqual({ due: [], next: null })
  })
})
