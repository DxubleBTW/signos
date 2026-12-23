import { describe, expect, it } from 'vitest'
import { ActionSchema } from '@shared/actions'
import type { Shortcut } from '@shared/settings'
import { actionOf, emptyForm, formFromShortcut, formToAction, normalizePhrase, validateShortcut, type ShortcutForm } from './shortcutForm'

const form = (patch: Partial<ShortcutForm>): ShortcutForm => ({ ...emptyForm('id-1'), ...patch })

describe('formToAction', () => {
  it('builds each action type with only its own fields', () => {
    expect(formToAction(form({ type: 'open_app', app: 'Notepad', site: 'ignored.com' }))).toEqual({ type: 'open_app', app: 'Notepad' })
    expect(formToAction(form({ type: 'volume', change: 'mute' }))).toEqual({ type: 'volume', change: 'mute' })
    expect(formToAction(form({ type: 'set_volume', level: '30' }))).toEqual({ type: 'set_volume', level: 30 })
    expect(formToAction(form({ type: 'press_key', key: 'save' }))).toEqual({ type: 'press_key', key: 'save' })
    expect(formToAction(form({ type: 'undo' }))).toEqual({ type: 'undo' })
  })

  it('leaves out optional fields that are empty', () => {
    expect(formToAction(form({ type: 'close_window', target: '  ' }))).toEqual({ type: 'close_window' })
    expect(formToAction(form({ type: 'draft_email', to: 'Sam', subject: '', body: '' }))).toEqual({ type: 'draft_email', to: 'Sam' })
  })

  it('turns a volume level that is not a whole number into NaN, so the schema refuses it', () => {
    expect(Number.isNaN((formToAction(form({ type: 'set_volume', level: '4.5' })) as { level: number }).level)).toBe(true)
  })

  it('always produces something ActionSchema accepts when the fields are filled', () => {
    const filled = form({ app: 'a', site: 'a.com', query: 'q', text: 't', target: 'w', name: 'n', level: '10' })
    for (const type of ['open_app', 'open_website', 'web_search', 'type_text', 'switch_window', 'close_window', 'volume', 'set_volume', 'open_file', 'draft_email', 'press_key', 'undo'] as const) {
      expect(ActionSchema.safeParse(formToAction({ ...filled, type })).success).toBe(true)
    }
  })
})

describe('validateShortcut', () => {
  it('returns a trimmed shortcut when the form is valid', () => {
    const result = validateShortcut(form({ phrase: '  start work ', type: 'open_app', app: ' Microsoft Teams ' }), [])
    expect(result).toEqual({ ok: true, shortcut: { id: 'id-1', phrase: 'start work', action: { type: 'open_app', app: 'Microsoft Teams' } } })
    expect(actionOf(result)).toEqual({ type: 'open_app', app: 'Microsoft Teams' })
  })

  it('puts plain messages on the right fields', () => {
    const result = validateShortcut(form({ phrase: 'a', type: 'open_app', app: '' }), [])
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.phrase).toBe('Use at least 2 letters.')
    expect(result.errors.app).toBe('Fill this in.')
  })

  it('refuses a volume level out of range', () => {
    const result = validateShortcut(form({ phrase: 'loud', type: 'set_volume', level: '150' }), [])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.level).toBe('Use a whole number from 0 to 100.')
  })

  it('refuses line breaks in text to type, so a shortcut can never press Enter', () => {
    const result = validateShortcut(form({ phrase: 'sign off', type: 'type_text', text: 'Thanks\nAvery' }), [])
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.text).toMatch(/one line/)
  })

  it('allows line breaks in an email body', () => {
    expect(validateShortcut(form({ phrase: 'note to sam', type: 'draft_email', body: 'Hi Sam,\nSee you soon.' }), []).ok).toBe(true)
  })

  it('refuses a phrase another shortcut already uses, ignoring case and punctuation', () => {
    const existing: Shortcut[] = [{ id: 'other', phrase: 'Start work!', action: { type: 'undo' } }]
    const result = validateShortcut(form({ phrase: 'start   WORK', type: 'undo' }), existing)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors.phrase).toBe('You already have a shortcut with these words.')
  })

  it('lets a shortcut keep its own phrase when edited', () => {
    const existing: Shortcut[] = [{ id: 'id-1', phrase: 'start work', action: { type: 'undo' } }]
    expect(validateShortcut(form({ phrase: 'start work', type: 'undo' }), existing).ok).toBe(true)
  })
})

describe('formFromShortcut', () => {
  it('round-trips every field', () => {
    const s: Shortcut = { id: 'x', phrase: 'email sam', action: { type: 'draft_email', to: 'sam@example.com', subject: 'Hi' } }
    const result = validateShortcut(formFromShortcut(s), [])
    expect(result).toEqual({ ok: true, shortcut: s })
  })
})

describe('normalizePhrase', () => {
  it('finds a duplicate the way the engine matches it', () => {
    const existing: Shortcut[] = [{ id: 'other', phrase: "Don't stop", action: { type: 'volume', change: 'up' } }]
    const result = validateShortcut(form({ phrase: 'dont stop', type: 'volume', change: 'up' }), existing)
    expect(!result.ok && result.errors.phrase).toBe('You already have a shortcut with these words.')
  })
  it('drops case, punctuation and extra spaces', () => {
    expect(normalizePhrase('  Open,  my   E-mail! ')).toBe('open my e mail')
  })
})
