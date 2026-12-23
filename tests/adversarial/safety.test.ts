import { describe, expect, it } from 'vitest'
import { assess } from '@engine/safety'
import type { Action } from '@shared/actions'

const editor = 'Untitled - Notepad'
const typing: Action = { type: 'type_text', text: 'hello' }
const risky: Action[] = [
  { type: 'close_window' },
  { type: 'close_window', target: 'Notes' },
  { type: 'press_key', key: 'enter' },
  { type: 'press_key', key: 'save' },
  { type: 'press_key', key: 'paste' },
  typing
]
const ordinary: Action[] = [
  { type: 'open_app', app: 'Chrome' },
  { type: 'open_website', site: 'example.org' },
  { type: 'web_search', query: 'weather' },
  { type: 'switch_window', target: 'Chrome' },
  { type: 'volume', change: 'mute' },
  { type: 'set_volume', level: 0 },
  { type: 'open_file', name: 'notes.txt' },
  { type: 'draft_email', to: 'Mom' },
  { type: 'press_key', key: 'copy' },
  { type: 'undo' }
]

describe.each(['rules', 'shortcut'] as const)('safety for %s', (by) => {
  it.each(risky)('requires Yes for %j', (action) => {
    expect(assess(action, { by, targetWindow: editor }).needsYes).toBe(true)
  })

  it.each([
    'Windows Terminal', 'Administrator: Windows PowerShell', 'PowerShell',
    'Command Prompt', 'C:\\Windows\\System32\\cmd.exe', 'WSL', 'Run',
    'pOwErShElL', '', '   ', null
  ])('requires Yes for typing into %j', (targetWindow) => {
    expect(assess(typing, { by, targetWindow }).needsYes).toBe(true)
  })

  it('requires Yes for typing in a known editor too, because it replaces selected text', () => {
    expect(assess(typing, { by, targetWindow: editor }).warnings).toEqual(['If text is selected there, this replaces it.'])
  })

  it('allows copying without Yes', () => {
    expect(assess({ type: 'press_key', key: 'copy' }, { by, targetWindow: editor }).needsYes).toBe(false)
  })
})

describe('Claude safety', () => {
  it.each([...ordinary, ...risky])('requires Yes for %j', (action) => {
    expect(assess(action, { by: 'claude', targetWindow: editor }).needsYes).toBe(true)
  })

  it('ignores a model-supplied safety flag', () => {
    const forged = { ...typing, needsYes: false }
    expect(assess(forged, { by: 'claude', targetWindow: editor }).needsYes).toBe(true)
  })
})

// Decided: yes, paste gets the same window check as typing. See src/engine/safety.test.ts.
