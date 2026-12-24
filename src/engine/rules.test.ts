import { describe, expect, it } from 'vitest'
import type { Action } from '@shared/actions'
import { interpretWithRules } from './rules'

const action = (s: string): Action | null => {
  const r = interpretWithRules(s)
  return r?.kind === 'action' ? r.action : null
}

describe('interpretWithRules', () => {
  const cases: [string, Action][] = [
    ['Open Chrome.', { type: 'open_app', app: 'Chrome' }],
    ['Can you please open the Notepad app?', { type: 'open_app', app: 'Notepad' }],
    ['I want to open Google Chrome.', { type: 'open_app', app: 'Google Chrome' }],
    ['Start Spotify', { type: 'open_app', app: 'Spotify' }],
    ['Open YouTube.', { type: 'open_website', site: 'YouTube' }],
    ['Go to wikipedia.org', { type: 'open_website', site: 'wikipedia.org' }],
    ['Search for the weather in Boston.', { type: 'web_search', query: 'the weather in Boston' }],
    // Sign-Speak writes the same signs this way too.
    ['Look for the weather in Boston.', { type: 'web_search', query: 'the weather in Boston' }],
    ['Write an email, Sam.', { type: 'draft_email', to: 'Sam' }],
    ['Look up pizza near me', { type: 'web_search', query: 'pizza near me' }],
    ['Google how to tie a tie', { type: 'web_search', query: 'how to tie a tie' }],
    ['Search the web for red shoes and blue socks', { type: 'web_search', query: 'red shoes and blue socks' }],
    ['Type hello, how are you?', { type: 'type_text', text: 'hello, how are you?' }],
    ['Write I will be late.', { type: 'type_text', text: 'I will be late.' }],
    ['Switch to Word.', { type: 'switch_window', target: 'Word' }],
    ['Go back to the Chrome window', { type: 'switch_window', target: 'Chrome' }],
    ['Close this window.', { type: 'close_window' }],
    ['Close it', { type: 'close_window' }],
    ['Close Notepad', { type: 'close_window', target: 'Notepad' }],
    // Sign-Speak reads the signs for "Close Notepad" this way now and then.
    ['Close to the notepad.', { type: 'close_window', target: 'notepad' }],
    ['Close to Notepad', { type: 'close_window', target: 'Notepad' }],
    ['Turn up the volume.', { type: 'volume', change: 'up' }],
    ['Volume down', { type: 'volume', change: 'down' }],
    ['Make it louder', { type: 'volume', change: 'up' }],
    ['Mute the computer.', { type: 'volume', change: 'mute' }],
    ['Unmute', { type: 'volume', change: 'unmute' }],
    ['Set the volume to 30 percent.', { type: 'set_volume', level: 30 }],
    ['Set volume to fifty', { type: 'set_volume', level: 50 }],
    ['Open my resume file.', { type: 'open_file', name: 'resume' }],
    ['Open the file called budget 2026', { type: 'open_file', name: 'budget 2026' }],
    ['Open report.pdf', { type: 'open_file', name: 'report.pdf' }],
    ['Open the budget document', { type: 'open_file', name: 'budget' }],
    ['Write an email to Sam.', { type: 'draft_email', to: 'Sam' }],
    ['Email sam@example.com', { type: 'draft_email', to: 'sam@example.com' }],
    ['Send an email to Sam about lunch on Friday', { type: 'draft_email', to: 'Sam', subject: 'lunch on Friday' }],
    [
      'Email Sam about lunch saying I will be ten minutes late.',
      { type: 'draft_email', to: 'Sam', subject: 'lunch', body: 'I will be ten minutes late.' }
    ],
    ['Draft an email', { type: 'draft_email' }],
    ['Copy that', { type: 'press_key', key: 'copy' }],
    ['Paste', { type: 'press_key', key: 'paste' }],
    ['Select all', { type: 'press_key', key: 'select_all' }],
    ['Save the file', { type: 'press_key', key: 'save' }],
    ['Press enter', { type: 'press_key', key: 'enter' }],
    ['Scroll down', { type: 'press_key', key: 'scroll_down' }],
    ['Go back', { type: 'press_key', key: 'go_back' }],
    ['Open a new tab', { type: 'press_key', key: 'new_tab' }],
    ['Show me the desktop', { type: 'press_key', key: 'show_desktop' }],
    ['Undo that', { type: 'undo' }]
  ]
  it.each(cases)('%s', (sentence, expected) => {
    expect(action(sentence)).toEqual(expected)
  })

  it.each([
    "Don't open Chrome.",
    'Do not close the window',
    'Never open Notepad',
    'I did not say open Chrome',
    'Stop Chrome from opening',
    'Please don’t close this window'
  ])('a negation is never an action: %s', (sentence) => {
    expect(interpretWithRules(sentence)).toEqual({ kind: 'unclear', reason: 'not_a_command' })
  })

  it('a negation inside the text to type is part of the text', () => {
    expect(action("Type I don't know")).toEqual({ type: 'type_text', text: "I don't know" })
  })

  it.each([
    'Open Chrome and delete my files',
    'Open Chrome then close Notepad',
    'I opened Chrome yesterday',
    'Did you open Chrome?',
    'She told me to close the window',
    'The window is open',
    'What time is it?',
    'My sister is coming over',
    'Close the door',
    'Open your mouth',
    'Can you hear me',
    'Open'
  ])('is left alone by the rules: %s', (sentence) => {
    expect(action(sentence)).toBeNull()
  })

  it.each(['Set volume to -90', 'Set the volume to \u221290', 'Set the volume to ninety nine or lower', 'Set the volume to twenty five or so'])(
    'does not read a level out of: %s',
    (sentence) => expect(action(sentence)).toBeNull()
  )

  it('still reads a level written with a hyphen', () => {
    expect(action('Set the volume to twenty-five')).toEqual({ type: 'set_volume', level: 25 })
  })

  it('a minus inside a name is fine', () => {
    expect(action('Open the file budget - 2026.xlsx')).toEqual({ type: 'open_file', name: 'budget - 2026.xlsx' })
  })

  it('an empty sentence is unclear', () => {
    expect(interpretWithRules('  . ')).toEqual({ kind: 'unclear', reason: 'empty' })
  })

  it('text too long for an action is not cut short', () => {
    expect(action('Type ' + 'a'.repeat(501))).toBeNull()
  })

  it('stays fast on very long input', () => {
    const start = performance.now()
    interpretWithRules('please '.repeat(2000) + 'open')
    interpretWithRules('open ' + 'a '.repeat(5000))
    expect(performance.now() - start).toBeLessThan(50)
  })
})

it('being close to a place closes nothing', () => {
  for (const s of ['Close to the store.', 'Close to home', 'Close to my house.', 'Close to the end']) expect(action(s)).toBeNull()
})
