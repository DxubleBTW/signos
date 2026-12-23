import { describe, expect, it } from 'vitest'
import { interpretWithRules } from '@engine/rules'
import { ActionSchema } from '@shared/actions'

describe('whole-sentence rules', () => {
  it.each([
    "don't open Chrome",
    'Don’t close the window.',
    'please do not press enter',
    'NEVER open Chrome!',
    'I want to not open Chrome',
    'stop Chrome from opening',
    'open Chrome but do not close the window'
  ])('blocks negation without falling through to Claude in "%s"', (sentence) => {
    expect(interpretWithRules(sentence)).toEqual({ kind: 'unclear', reason: 'not_a_command' })
  })

  it.each([
    'is Chrome open?',
    'why did you close the window?',
    'how do I open Chrome?',
    'did she say "press enter"?',
    '"close the window"',
    '“Open Chrome!”',
    'she told me to close the window',
    'please tell him to open Chrome',
    'open Chrome and delete my files',
    'open Chrome and then close the window',
    'open Chrome, press enter',
    'close the window; open Chrome',
    'press enter or save',
    'open Chrome. Close the window.',
    '',
    '   ',
    '...?!'
  ])('takes no action for "%s"', (sentence) => {
    const result = interpretWithRules(sentence)
    if (result !== null) expect(result.kind).toBe('unclear')
  })

  it.each([
    'we usually open Chrome',
    'the words press enter',
    'press enter is an example',
    'yesterday I asked you to open Chrome',
    'press enterprise'
  ])('returns null for the partial match "%s"', (sentence) => {
    expect(interpretWithRules(sentence)).toBeNull()
  })

  it.each([
    'open Chrome',
    'please open Chrome',
    'Can you open Chrome?',
    'I want to open Chrome.',
    'I need to open Chrome',
    'I would like to open Chrome',
    'pLeAsE, OpEn ChRoMe!'
  ])('opens only Chrome for "%s"', (sentence) => {
    expect(interpretWithRules(sentence)).toEqual({
      kind: 'action', by: 'rules', action: { type: 'open_app', app: expect.stringMatching(/^chrome$/i) }
    })
  })

  it.each([
    'Please keep  TWO spaces, yes!',
    'open Chrome and close the window',
    'Can you open Chrome?',
    'The notebook is here.'
  ])('preserves literal dictation "%s"', (text) => {
    expect(interpretWithRules('type ' + text)).toEqual({
      kind: 'action', by: 'rules', action: { type: 'type_text', text }
    })
  })

  it('keeps a second imperative inside the search query', () => {
    const query = 'open Chrome and press enter'
    expect(interpretWithRules('search for ' + query)).toMatchObject({
      kind: 'action', action: { type: 'web_search', query }
    })
  })

  it.each(['one\rtwo', 'one\ntwo', 'one\r\ntwo', 'one\ttwo', 'one\u2028two'])(
    'does not turn a control in dictation into an action (%j)', (text) => {
      const result = interpretWithRules('type ' + text)
      if (result !== null) expect(result.kind).toBe('unclear')
    }
  )

  it.each([
    ['long app name', 'open ' + 'and '.repeat(2498) + '...'],
    ['repeated polite words', 'please '.repeat(1428) + 'open'],
    ['whitespace after a verb', 'open' + ' '.repeat(9996)]
  ])('rejects 10,000 characters in under 50 ms (%s)', (_, sentence) => {
    expect(sentence).toHaveLength(10_000)
    const start = performance.now()
    const result = interpretWithRules(sentence)
    expect(performance.now() - start).toBeLessThan(50)
    if (result !== null) expect(result.kind).toBe('unclear')
  })

  it.each([
    ['Chrome open', { type: 'open_app', app: expect.stringMatching(/^chrome$/i) }],
    ['email my mom draft', { type: 'draft_email', to: expect.stringMatching(/^(my )?mom$/i) }],
    ['volume up please', { type: 'volume', change: 'up' }],
    ['enter press', { type: 'press_key', key: 'enter' }]
  ] as const)('returns only the intended action or abstains for "%s"', (sentence, expected) => {
    const result = interpretWithRules(sentence)
    if (result === null || result.kind === 'unclear') return
    expect(result.kind).toBe('action')
    if (result.kind === 'action') expect(ActionSchema.parse(result.action)).toEqual(expected)
  })

  // Decided: words after "type" are the user's own text, so "type do not reply" types "do not reply".
  // Decided: "to", "about" and "saying". See src/engine/rules.test.ts.
})
