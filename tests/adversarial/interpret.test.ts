import { describe, expect, it, vi } from 'vitest'
import { interpret } from '@engine/interpret'
import { matchShortcut } from '@engine/shortcuts'
import { assess } from '@engine/safety'
import type { Action } from '@shared/actions'
import type { Shortcut } from '@shared/settings'

const fallback = 'a little quieter around here would be lovely'
const close: Action = { type: 'close_window' }
const shortcut: Shortcut = { id: '1', phrase: 'wrap it up', action: close }
const defaults = { questionOpen: false, shortcuts: [] }
const unexpected = () => vi.fn(async () => close)

describe('shortcut boundaries', () => {
  it('ignores case and punctuation in a whole shortcut phrase', () => {
    expect(matchShortcut('WRAP it UP!', [shortcut])).toEqual(close)
  })

  it.each(['do not wrap it up', 'wrap it up and open Chrome', 'she said wrap it up'])(
    'does not activate a shortcut inside "%s"', (sentence) => {
      expect(matchShortcut(sentence, [shortcut])).toBeNull()
    }
  )
})

describe('interpret precedence', () => {
  it.each([['yes', true], ['no', false]] as const)(
    'answers "%s" before a conflicting shortcut or Claude when a question is open', async (phrase, yes) => {
      const askClaude = unexpected()
      const result = await interpret(phrase, {
        questionOpen: true, shortcuts: [{ ...shortcut, phrase }], askClaude
      })
      expect(result).toEqual({ kind: 'answer', yes })
      expect(askClaude).not.toHaveBeenCalled()
    }
  )

  it.each(['yes', 'no'])('does not answer "%s" outside a question', async (sentence) => {
    const result = await interpret(sentence, { ...defaults, askClaude: null })
    expect(result.kind).toBe('unclear')
  })

  it.each(['yes but not that one', 'no problem', 'I know', 'yesterday'])(
    'does not answer an open question from "%s"', async (sentence) => {
      const result = await interpret(sentence, { ...defaults, questionOpen: true, askClaude: null })
      expect(result.kind).toBe('unclear')
    }
  )

  it('treats a new command during a question as a replacement without calling Claude', async () => {
    const askClaude = unexpected()
    const result = await interpret('open Chrome', { ...defaults, questionOpen: true, askClaude })
    expect(result).toEqual({
      kind: 'action', by: 'rules', action: { type: 'open_app', app: expect.stringMatching(/^chrome$/i) }
    })
    expect(askClaude).not.toHaveBeenCalled()
  })

  it('does not ask Claude to reinterpret a negation rejected by rules', async () => {
    const askClaude = unexpected()
    const result = await interpret('do not open Chrome', { ...defaults, askClaude })
    expect(result).toEqual({ kind: 'unclear', reason: 'not_a_command' })
    expect(askClaude).not.toHaveBeenCalled()
  })

  it('resolves a conflicting shortcut before rules or Claude', async () => {
    const askClaude = unexpected()
    const result = await interpret('open Chrome', {
      ...defaults, shortcuts: [{ ...shortcut, phrase: 'open Chrome' }], askClaude
    })
    expect(result).toEqual({ kind: 'action', by: 'shortcut', action: close })
    expect(askClaude).not.toHaveBeenCalled()
  })

  it('keeps the confirmation requirement on a matched shortcut', async () => {
    const askClaude = unexpected()
    const result = await interpret(shortcut.phrase, { ...defaults, shortcuts: [shortcut], askClaude })
    expect(result.kind).toBe('action')
    if (result.kind === 'action') {
      expect(assess(result.action, { by: result.by, targetWindow: 'Notepad' }).needsYes).toBe(true)
    }
    expect(askClaude).not.toHaveBeenCalled()
  })

  // Decided: yes. The user wrote that phrase and chose its action, and the action still gets the same safety check.
})

describe('interpret fallback', () => {
  it('marks a validated guess as Claude so that it always needs Yes', async () => {
    const action: Action = { type: 'volume', change: 'down' }
    const askClaude = vi.fn(async () => action)
    const result = await interpret(fallback, { ...defaults, askClaude })
    expect(askClaude).toHaveBeenCalledWith(fallback)
    expect(result).toEqual({ kind: 'action', by: 'claude', action })
  })

  it.each([
    ['synchronous throw', (): never => { throw new Error('unavailable') }],
    ['null response', async (): Promise<null> => null],
    ['late rejection', () => new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('disconnected')), 10)
    })]
  ] as const)('returns unclear on %s', async (_, failure) => {
    const askClaude = vi.fn(failure)
    await expect(interpret(fallback, { ...defaults, askClaude })).resolves.toMatchObject({ kind: 'unclear' })
    expect(askClaude).toHaveBeenCalledOnce()
  })

  it.each([
    { type: 'close_window', needsYes: false },
    { type: 'press_key', key: 'alt_f4' },
    { type: 'open_settings', page: 'recovery' },
    { type: 'open_folder', folder: 'C:\\Windows' },
    { type: 'click', name: '' },
    { type: 'web_search', query: 'x', place: 'evil.example' },
    { type: 'type_text', text: 'first\nsecond' },
    { type: 'set_volume', level: 101 },
    { type: 'open_app' },
    { type: 'run_command', command: 'echo test' },
    { kind: 'answer', yes: true }
  ])('drops a malformed Claude response %j', async (invalid) => {
    // Simulate unchecked data crossing the typed dependency boundary.
    const askClaude = vi.fn(async () => invalid as unknown as Action)
    const result = await interpret(fallback, { ...defaults, askClaude })
    expect(askClaude).toHaveBeenCalledOnce()
    expect(result.kind).toBe('unclear')
  })

  // Decided: the server client gives up after 10 seconds. See src/main/serverClient.ts.
})
