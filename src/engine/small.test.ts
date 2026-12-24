import { describe, expect, it, vi } from 'vitest'
import type { Action } from '@shared/actions'
import { readAnswer } from './answers'
import { describeAction, detailsOf } from './describe'
import { interpret } from './interpret'
import { bestMatch } from './match'
import { matchShortcut } from './shortcuts'
import { siteUrl } from './sites'

describe('readAnswer', () => {
  it.each(['Yes.', 'yes please', 'Yeah', 'OK', 'Do it.', 'Yes, do it', 'Correct'])('yes: %s', (s) => expect(readAnswer(s)).toBe(true))
  it.each(['No.', 'no thanks', 'Cancel', 'Nope', 'Stop', "Don't do it", 'Wrong'])('no: %s', (s) => expect(readAnswer(s)).toBe(false))
  it.each(['yes but not that one', 'no problem', 'I know', 'yesterday', 'Open Chrome', '', 'okay open Word', '"yes"', '\u201cYes.\u201d', "'yes'", '\u00abyes\u00bb', 'Yes\uff1f', 'yes\u061f', '"no"'])('neither: %s', (s) =>
    expect(readAnswer(s)).toBeNull()
  )
})

describe('matchShortcut', () => {
  const shortcuts = [{ id: '1', phrase: 'Good morning', action: { type: 'open_app', app: 'Outlook' } as Action }]
  it('ignores case and punctuation', () => expect(matchShortcut('good MORNING!', shortcuts)).toEqual(shortcuts[0]!.action))
  it('needs the whole sentence', () => expect(matchShortcut('Good morning everyone', shortcuts)).toBeNull())
})

describe('siteUrl', () => {
  it.each([
    ['YouTube', 'https://www.youtube.com/'],
    ['gmail', 'https://mail.google.com/'],
    ['wikipedia.org', 'https://wikipedia.org/'],
    ['https://example.com', 'https://example.com/']
  ])('%s', (site, url) => expect(siteUrl(site)).toBe(url))
  it.each([
    'javascript:alert(1)',
    'file:///c:/x',
    'http://a:b@example.com',
    'user@example.com',
    '127.0.0.1',
    'localhost',
    'example.com:8080',
    'printer.local',
    'аpple.com',
    'xn--pple-43d.com',
    'example.com/../../x',
    'something unknown',
    ''
  ])('refuses %s', (site) => expect(siteUrl(site)).toBeNull())
})

describe('bestMatch', () => {
  const id = (s: string) => s
  const apps = ['Google Chrome', 'Word', 'WordPad', 'Excel', 'Visual Studio Code', 'Visual Studio 2026', 'Notepad', 'Calculator']
  it.each([
    ['chrome', 'Google Chrome'],
    ['Word', 'Word'],
    ['note pad', 'Notepad'],
    ['calculater', 'Calculator'],
    ['visual studio code', 'Visual Studio Code']
  ])('%s', (name, expected) => expect(bestMatch(name, apps, id)).toBe(expected))
  it.each(['visual studio', 'photoshop', 'o', '', 'the'])('does not guess for "%s"', (name) => expect(bestMatch(name, apps, id)).toBeNull())
  it('does not pick between two things with the same name', () => expect(bestMatch('word', ['Word', 'Word'], id)).toBeNull())
})

describe('describeAction', () => {
  it('names the thing it acts on', () => {
    expect(describeAction({ type: 'close_window', target: 'Notepad' }, null)).toEqual({ title: 'Close Notepad', question: 'Close Notepad?' })
    expect(describeAction({ type: 'close_window' }, 'Untitled - Notepad').title).toBe('Close Untitled - Notepad')
    expect(describeAction({ type: 'draft_email', to: 'Sam' }, null).title).toBe('Start an email to Sam')
  })
})

describe('detailsOf', () => {
  const long = 'a '.repeat(40).trim()
  it('gives the whole text when the title cuts it off', () => {
    expect(detailsOf({ type: 'type_text', text: long })).toEqual([{ label: 'Text', text: long }])
    expect(detailsOf({ type: 'web_search', query: long })).toEqual([{ label: 'Search', text: long }])
  })
  it('gives nothing when the title already shows all of it', () => {
    expect(detailsOf({ type: 'type_text', text: 'hello' })).toEqual([])
    expect(detailsOf({ type: 'web_search', query: 'cats' })).toEqual([])
    expect(detailsOf({ type: 'draft_email', to: 'Sam' })).toEqual([])
    expect(detailsOf({ type: 'draft_email' })).toEqual([])
    expect(detailsOf({ type: 'open_app', app: 'Word' })).toEqual([])
  })
  it('lists every part of an email', () => {
    expect(detailsOf({ type: 'draft_email', to: 'Sam', subject: 'Hi', body: 'a\nb' })).toEqual([
      { label: 'To', text: 'Sam' },
      { label: 'Subject', text: 'Hi' },
      { label: 'Message', text: 'a\nb' }
    ])
    expect(detailsOf({ type: 'draft_email', to: long })).toEqual([{ label: 'To', text: long }])
  })
})

describe('interpret', () => {
  const open = (app: string): Action => ({ type: 'open_app', app })
  const base = { shortcuts: [], questionOpen: false, askClaude: null }

  it('does not ask Claude when a rule matches', async () => {
    const askClaude = vi.fn(async () => open('x'))
    expect(await interpret('Open Chrome', { ...base, askClaude })).toEqual({ kind: 'action', action: open('Chrome'), by: 'rules' })
    expect(askClaude).not.toHaveBeenCalled()
  })
  it('does not ask Claude about a negated command', async () => {
    const askClaude = vi.fn(async () => open('x'))
    expect((await interpret("Don't open Chrome", { ...base, askClaude })).kind).toBe('unclear')
    expect(askClaude).not.toHaveBeenCalled()
  })
  it('reads yes as an answer only while a question is open', async () => {
    expect(await interpret('Yes', { ...base, questionOpen: true })).toEqual({ kind: 'answer', yes: true })
    expect((await interpret('Yes', base)).kind).toBe('unclear')
  })
  it('a shortcut wins over a rule', async () => {
    const shortcuts = [{ id: '1', phrase: 'open chrome', action: open('Edge') }]
    expect(await interpret('Open Chrome.', { ...base, shortcuts })).toEqual({ kind: 'action', action: open('Edge'), by: 'shortcut' })
  })
  it('uses Claude for a loose sentence', async () => {
    const r = await interpret('I feel like hearing some music', { ...base, askClaude: async () => open('Spotify') })
    expect(r).toEqual({ kind: 'action', action: open('Spotify'), by: 'claude' })
  })
  it('drops an answer from Claude that is not on the list', async () => {
    const askClaude = async () => ({ type: 'run_command', command: 'del *' }) as unknown as Action
    expect(await interpret('clean my computer', { ...base, askClaude })).toEqual({ kind: 'unclear', reason: 'not_a_command' })
  })
  it('says so when Claude cannot be reached', async () => {
    const askClaude = async () => Promise.reject(new Error('offline'))
    expect(await interpret('I feel like music', { ...base, askClaude })).toEqual({ kind: 'unclear', reason: 'helper_unavailable' })
    expect(await interpret('I feel like music', base)).toEqual({ kind: 'unclear', reason: 'helper_unavailable' })
  })
})

describe('a sentence known by its movement', () => {
  const base = { shortcuts: [], questionOpen: false, askClaude: null, signedLike: 'Switch to Chrome.' }
  it('stands in for words the rules do not know', async () => {
    expect(await interpret('Sophomore.', base)).toEqual({ kind: 'action', action: { type: 'switch_window', target: 'Chrome' }, by: 'moves', sentence: 'Switch to Chrome.' })
    expect(await interpret('', base)).toMatchObject({ by: 'moves' })
    expect(await interpret('No.', base)).toMatchObject({ by: 'moves' })
  })
  it('never wins over words the rules know, an answer, or a "do not"', async () => {
    expect(await interpret('Open Notepad.', base)).toMatchObject({ by: 'rules', action: { type: 'open_app' } })
    expect(await interpret('No.', { ...base, questionOpen: true })).toEqual({ kind: 'answer', yes: false })
    for (const words of ["Don't switch to Chrome.", 'Don’t go there', 'I do not want that', 'Never switch.']) expect((await interpret(words, base)).kind).toBe('unclear')
  })
  it('is asked before Claude, and can be one of the shortcuts', async () => {
    const askClaude = vi.fn(async () => null)
    const shortcuts = [{ id: '1', phrase: 'start work', action: { type: 'open_app' as const, app: 'Teams' } }]
    expect(await interpret('Star walk.', { ...base, signedLike: 'Start work', shortcuts, askClaude })).toMatchObject({ by: 'moves', action: { app: 'Teams' } })
    expect(askClaude).not.toHaveBeenCalled()
  })
  it('a sentence that means nothing changes nothing', async () => {
    expect((await interpret('Sophomore.', { ...base, signedLike: 'Blue sky' })).kind).toBe('unclear')
  })
})

it('blocks negation with the modifier apostrophe recognised by tidy', async () => {
  const result = await interpret('I couldn\u02bct do that', {
    shortcuts: [], questionOpen: false, askClaude: null, signedLike: 'Open Chrome.'
  })
  expect(result.kind).toBe('unclear')
})
