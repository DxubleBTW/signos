import { describe, expect, it } from 'vitest'
import { createTurns, type Hands } from './turns'

const MOVING: Hands = { seen: 2, motion: 1.2 }
const STILL_UP: Hands = { seen: 1, motion: 0.02 }
const GONE: Hands = { seen: 0, motion: 0 }

/** Feeds the detector like the app does, 20 times a second. */
function run() {
  const log: [string, number][] = []
  let t = 0
  const missed: (number | null)[] = []
  const turns = createTurns({ start: (ms) => (missed.push(ms), log.push(['start', t])), stop: () => log.push(['stop', t]) })
  return {
    log,
    missed,
    end: () => turns.end(),
    words: () => log.map(([w]) => w),
    activity: (signing: boolean) => turns.activity(signing, t),
    hands(h: Hands | null, ms: number) {
      for (const end = t + ms; t < end; t += 50) {
        if (h) turns.hands(h, t)
        turns.tick(t)
      }
    }
  }
}

describe('when a sentence starts and stops', () => {
  it('starts when Sign-Speak sees signing and stops when it sees the end', () => {
    const r = run()
    r.hands(MOVING, 1000)
    expect(r.log).toEqual([])
    r.activity(true)
    r.hands(MOVING, 1700)
    r.hands(STILL_UP, 300)
    r.activity(false)
    expect(r.log).toEqual([['start', 1000], ['stop', 3000]])
  })
  it('stops soon after the hands go down, even if Sign-Speak never says so', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 2000)
    r.hands(GONE, 5000)
    expect(r.words()).toEqual(['start', 'stop'])
    expect(r.log[1]![1]).toBeGreaterThanOrEqual(2700)
    expect(r.log[1]![1]).toBeLessThanOrEqual(3100)
  })
  it('waits longer when the hands are still up, because signers hold signs', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 2000)
    r.hands(STILL_UP, 900)
    r.hands(MOVING, 1000)
    expect(r.words()).toEqual(['start'])
    r.hands(STILL_UP, 3000)
    expect(r.words()).toEqual(['start', 'stop'])
    expect(r.log[1]![1]).toBeGreaterThanOrEqual(5000)
  })
  it('one frame without hands is not the end', () => {
    const r = run()
    r.activity(true)
    for (let i = 0; i < 20; i++) {
      r.hands(GONE, 200)
      r.hands(MOVING, 200)
    }
    expect(r.words()).toEqual(['start'])
  })
  it('starts again on new movement when Sign-Speak still reports the old signing', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 1000)
    r.hands(GONE, 2000)
    r.hands(MOVING, 1000)
    expect(r.words()).toEqual(['start', 'stop', 'start'])
  })
  it('a hand that only twitches does not start a sentence again', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 1000)
    r.hands(GONE, 2000)
    r.hands(MOVING, 100)
    r.hands(STILL_UP, 2000)
    expect(r.words()).toEqual(['start', 'stop'])
  })
  it('moving hands alone never start a sentence', () => {
    const r = run()
    r.hands(MOVING, 10_000)
    expect(r.log).toEqual([])
  })
  it('cuts a sentence off after 25 seconds, so nothing can run on and on', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 25_100)
    expect(r.log.slice(0, 2)).toEqual([['start', 0], ['stop', 25_000]])
  })
  it('without hand tracking it follows Sign-Speak, with the same time limit', () => {
    const r = run()
    r.activity(true)
    r.hands(null, 60_000)
    expect(r.log).toEqual([['start', 0], ['stop', 25_000]])
    r.activity(false)
    r.activity(true)
    expect(r.words()).toEqual(['start', 'stop', 'start'])
  })
  it('does not end a sentence when no hands were found at any time in it', () => {
    const r = run()
    r.activity(true)
    r.hands(GONE, 5000)
    expect(r.words()).toEqual(['start'])
  })
  it('does not split a sentence when Sign-Speak loses it for a moment while the hands still move', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 1000)
    r.activity(false)
    r.hands(MOVING, 400)
    r.activity(true)
    r.hands(MOVING, 1000)
    expect(r.words()).toEqual(['start'])
    r.activity(false)
    r.hands(STILL_UP, 500)
    expect(r.words()).toEqual(['start', 'stop'])
  })
  it('believes Sign-Speak when it says idle for longer, even if the hands move', () => {
    const r = run()
    r.activity(true)
    r.hands(MOVING, 1000)
    r.activity(false)
    r.hands(MOVING, 3000)
    expect(r.words()).toEqual(['start', 'stop'])
    expect(r.log[1]![1]).toBeLessThanOrEqual(2300)
  })
  it('tells how much signing was missed before Sign-Speak noticed it', () => {
    const r = run()
    r.hands(MOVING, 1000)
    r.hands(GONE, 2000)
    r.hands(MOVING, 800)
    r.hands(STILL_UP, 200)
    r.hands(MOVING, 800)
    r.activity(true)
    expect(r.missed[0]).toBeGreaterThanOrEqual(1700)
    expect(r.missed[0]).toBeLessThanOrEqual(1900)
  })
  it('does not know what was missed without hand tracking', () => {
    const r = run()
    r.activity(true)
    expect(r.missed).toEqual([null])
  })
  it('can be told that the sentence is over, once', () => {
    const r = run()
    r.end()
    r.activity(true)
    r.hands(MOVING, 500)
    r.end()
    r.end()
    r.activity(false)
    expect(r.words()).toEqual(['start', 'stop'])
  })
  it('repeated reports of the same state change nothing', () => {
    const r = run()
    r.activity(true)
    r.activity(true)
    r.activity(false)
    r.activity(false)
    expect(r.words()).toEqual(['start', 'stop'])
  })
})
