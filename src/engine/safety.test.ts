import { describe, expect, it } from 'vitest'
import { KEY_COMMANDS, type Action } from '@shared/actions'
import { assess } from './safety'

const ctx = { by: 'rules' as const, targetWindow: 'Untitled - Notepad' }

describe('assess', () => {
  it.each<Action>([
    { type: 'close_window' },
    { type: 'close_window', target: 'Word' },
    { type: 'press_key', key: 'enter' },
    { type: 'press_key', key: 'save' }
  ])('needs Yes: %o', (action) => {
    const r = assess(action, ctx)
    expect(r.needsYes).toBe(true)
    expect(r.warnings.length).toBeGreaterThan(0)
  })

  it.each<Action>([
    { type: 'open_app', app: 'Chrome' },
    { type: 'web_search', query: 'cats' },
    { type: 'type_text', text: 'hi' },
    { type: 'switch_window', target: 'Word' },
    { type: 'volume', change: 'up' },
    { type: 'open_file', name: 'cv' },
    { type: 'draft_email', to: 'Sam' },
    ...KEY_COMMANDS.filter((k) => k !== 'enter' && k !== 'save').map((key) => ({ type: 'press_key' as const, key }))
  ])('is ordinary: %o', (action) => {
    expect(assess(action, ctx)).toEqual({ needsYes: false, warnings: [] })
  })

  it('anything Claude worked out needs Yes', () => {
    expect(assess({ type: 'open_app', app: 'Chrome' }, { ...ctx, by: 'claude' }).needsYes).toBe(true)
  })

  it('a shortcut gets no special treatment', () => {
    expect(assess({ type: 'close_window' }, { ...ctx, by: 'shortcut' }).needsYes).toBe(true)
  })

  it.each([
    'Windows PowerShell',
    'Administrator: Command Prompt',
    'C:\\WINDOWS\\system32\\cmd.exe',
    'avery@pc: ~ - Ubuntu',
    'Terminal',
    'Run',
    'Git Bash',
    'MINGW64:/c/Users',
    null,
    ''
  ])('typing or pasting into %s needs Yes', (targetWindow) => {
    expect(assess({ type: 'type_text', text: 'dir' }, { by: 'rules', targetWindow }).needsYes).toBe(true)
    expect(assess({ type: 'press_key', key: 'paste' }, { by: 'rules', targetWindow }).needsYes).toBe(true)
  })

  it('a document that only mentions running is ordinary', () => {
    expect(assess({ type: 'type_text', text: 'x' }, { by: 'rules', targetWindow: 'Running plan - Word' }).needsYes).toBe(false)
  })
})
