import { describe, expect, it } from 'vitest'
import { GROUPS } from '../../src/data/sentences'
import { START } from '../../src/sim/desktop'
import { FRESH, step, WAIT_SECONDS, type Event, type Session } from '../../src/sim/session'

const play = (events: Event[], from: Session = FRESH) => events.reduce(step, from)
const sign = (sentence: string): Event => ({ type: 'sign', sentence, atOnce: true })

describe('the pretend SignOS', () => {
  it('asks before it closes a window, and closes it on Yes', () => {
    const asked = play([sign('Close Notepad')])
    expect(asked.offer).toMatchObject({ question: 'Close Notepad?', needsYes: true, left: null })
    expect(asked.desktop).toBe(START)
    const done = step(asked, { type: 'answer', yes: true })
    expect(done.desktop.windows).toEqual([])
    expect(done.result?.message).toBe('Closed Shopping list - Notepad.')
  })
  it('changes nothing on No', () => {
    const s = play([sign('Close Notepad'), { type: 'answer', yes: false }])
    expect(s.desktop).toBe(START)
    expect(s.result?.message).toBe('Dropped. Nothing ran.')
  })
  it('takes a signed yes as the answer while a question is open, and not otherwise', () => {
    expect(play([sign('Close Notepad'), sign('Yes')]).desktop.windows).toEqual([])
    expect(play([sign('Yes')]).result?.ok).toBe(false)
  })
  it('runs a safe action by itself after the countdown, and never one that needs Yes', () => {
    const seconds = Array.from({ length: WAIT_SECONDS }, () => ({ type: 'second' }) as const)
    expect(play([sign('Open the calculator'), ...seconds]).desktop.windows.at(-1)?.app).toBe('Calculator')
    expect(play([sign('Close Notepad'), ...seconds, ...seconds]).offer).not.toBeNull()
  })
  it('waits for Yes every time when that is switched on', () => {
    const s = play([{ type: 'alwaysAsk', on: true }, sign('Open YouTube'), { type: 'second' }])
    expect(s.offer?.left).toBeNull()
  })
  it("does nothing for a sentence with don't, or one that is not a command", () => {
    for (const sentence of ["Don't close Notepad", 'My sister is visiting next week']) {
      const s = play([sign(sentence)])
      expect(s.offer).toBeNull()
      expect(s.desktop).toBe(START)
    }
  })
  it('lets the words arrive one by one before it reads them', () => {
    let s = step(FRESH, { type: 'sign', sentence: 'Close Notepad', atOnce: false })
    for (const shown of [1, 2]) expect((s = step(s, { type: 'word' }))).toMatchObject({ shown, offer: null })
    expect(step(s, { type: 'word' }).offer).not.toBeNull()
  })
  it('undoes the last action, but not a closed window', () => {
    const typed = play([sign('Type meet me at noon'), { type: 'answer', yes: true }])
    expect(typed.desktop.windows[0]!.text).toBe('meet me at noon')
    expect(step(typed, { type: 'undo' }).desktop.windows[0]!.text).toBe('')
    expect(play([sign('Close Notepad'), { type: 'answer', yes: true }]).desktop.before).toBeNull()
  })
})

describe('the list of sentences', () => {
  it('is grouped by the rules of the app', () => {
    expect(GROUPS.asks.map((l) => l.sentence)).toEqual(['Close Notepad', 'Click Reply', 'Click the Subscribe button', 'Press Enter', 'Type meet me at noon', 'Paste', 'Save', 'Lock the computer'])
    expect(GROUPS.never.map((l) => l.sentence)).toEqual(["Don't close Notepad", 'My sister is visiting next week'])
    expect(GROUPS.runs).toHaveLength(28)
  })
})
