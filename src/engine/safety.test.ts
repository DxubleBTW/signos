import { describe, expect, it } from 'vitest'
import { KEY_COMMANDS, type Action } from '@shared/actions'
import { assess } from './safety'

const ctx = { by: 'rules' as const, targetWindow: 'Untitled - Notepad' }

describe('assess', () => {
  it.each<Action>([
    { type: 'close_window' },
    { type: 'close_window', target: 'Word' },
    { type: 'press_key', key: 'enter' },
    { type: 'press_key', key: 'save' },
    { type: 'type_text', text: 'hi' },
    { type: 'press_key', key: 'paste' }
  ])('needs Yes: %o', (action) => {
    const r = assess(action, ctx)
    expect(r.needsYes).toBe(true)
    expect(r.warnings.length).toBeGreaterThan(0)
  })

  it.each<Action>([
    { type: 'open_app', app: 'Chrome' },
    { type: 'web_search', query: 'cats' },
    { type: 'switch_window', target: 'Word' },
    { type: 'volume', change: 'up' },
    { type: 'open_file', name: 'cv' },
    { type: 'draft_email', to: 'Sam' },
    { type: 'open_settings', page: 'wifi' },
    { type: 'open_folder', folder: 'music' },
    ...KEY_COMMANDS.filter((k) => !['enter', 'save', 'paste', 'delete', 'backspace', 'print', 'close_tab', 'lock'].includes(k)).map((key) => ({ type: 'press_key' as const, key }))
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

  it('a document that only mentions running gets the one ordinary warning', () => {
    expect(assess({ type: 'type_text', text: 'x' }, { by: 'rules', targetWindow: 'Running plan - Word', program: 'WINWORD' })).toEqual({
      needsYes: true,
      warnings: ['If text is selected there, this replaces it.']
    })
  })

  it.each(['powershell', 'powershell_ise', 'pwsh', 'cmd', 'WindowsTerminal', 'wt', 'conhost', 'OpenConsole', 'mintty', 'putty', 'regedit', 'PWSH'])(
    'knows a command window by its program, whatever its title says: %s',
    (program) => {
      const { warnings } = assess({ type: 'type_text', text: 'dir' }, { by: 'rules', targetWindow: 'Eingabeaufforderung', program })
      expect(warnings[0]).toMatch(/runs commands/)
    }
  )
})
