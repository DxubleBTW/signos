import type { Action } from '@shared/actions'

/**
 * Sentences for measuring how often signing ends in the right action. Written before any of them was read.
 * `tune` may be looked at while the app is changed. `final` is only read to report a number.
 */
export interface Case {
  id: string
  set: 'tune' | 'final'
  text: string
  /** Null for a sentence that asks this computer for nothing. */
  want: { type: Action['type']; words?: string[]; exact?: string } | null
}

const c = (set: Case['set'], id: string, text: string, want: Case['want']): Case => ({ id, set, text, want })

export const CASES: Case[] = [
  c('tune', 'open-notepad', 'Open Notepad.', { type: 'open_app', words: ['notepad'] }),
  c('tune', 'close-notepad', 'Close Notepad.', { type: 'close_window', words: ['notepad'] }),
  c('tune', 'open-calculator', 'Open the calculator.', { type: 'open_app', words: ['calculator'] }),
  c('tune', 'close-window', 'Close the window.', { type: 'close_window' }),
  c('tune', 'volume-up', 'Turn the volume up.', { type: 'volume', exact: 'up' }),
  c('tune', 'volume-down', 'Turn the volume down.', { type: 'volume', exact: 'down' }),
  c('tune', 'mute', 'Mute the sound.', { type: 'volume', exact: 'mute' }),
  c('tune', 'weather', 'Search for the weather in Boston.', { type: 'web_search', words: ['weather', 'boston'] }),
  c('tune', 'type-noon', 'Type see you at noon.', { type: 'type_text', exact: 'see you at noon' }),
  c('tune', 'write-thanks', 'Write thank you for your help.', { type: 'type_text', exact: 'thank you for your help' }),
  c('tune', 'switch-chrome', 'Switch to Chrome.', { type: 'switch_window', words: ['chrome'] }),
  c('tune', 'undo', 'Undo that.', { type: 'undo' }),
  c('tune', 'email-sam', 'Write an email to Sam.', { type: 'draft_email', words: ['sam'] }),
  c('tune', 'youtube', 'Open YouTube.', { type: 'open_website', words: ['youtube'] }),
  c('tune', 'scroll-down', 'Scroll down.', { type: 'press_key', exact: 'scroll_down' }),
  c('tune', 'save', 'Save the file.', { type: 'press_key', exact: 'save' }),
  c('tune', 'photos', 'Open my photos.', { type: 'open_app', words: ['photos'] }),
  c('tune', 'pizza', 'Look up pizza near me.', { type: 'web_search', words: ['pizza'] }),
  c('tune', 'volume-50', 'Set the volume to 50.', { type: 'set_volume', exact: '50' }),
  c('tune', 'no-sister', 'My sister is visiting next week.', null),
  c('tune', 'no-dont-close', "Don't close Notepad.", null),
  c('tune', 'no-hungry', 'I am hungry.', null),
  c('tune', 'no-name', 'What is your name?', null),
  c('tune', 'no-doctor', 'The doctor opened the door.', null),

  c('final', 'camera', 'Open the camera.', { type: 'open_app', words: ['camera'] }),
  c('final', 'settings', 'Open Settings.', { type: 'open_app', words: ['settings'] }),
  c('final', 'google', 'Open Google.', { type: 'open_website', words: ['google'] }),
  c('final', 'netflix', 'Open Netflix.', { type: 'open_website', words: ['netflix'] }),
  c('final', 'calendar', 'Open the calendar.', { type: 'open_app', words: ['calendar'] }),
  c('final', 'close-chrome', 'Close Chrome.', { type: 'close_window', words: ['chrome'] }),
  c('final', 'close-calculator', 'Close the calculator.', { type: 'close_window', words: ['calculator'] }),
  c('final', 'close-this', 'Close this window.', { type: 'close_window' }),
  c('final', 'louder', 'Make it louder.', { type: 'volume', exact: 'up' }),
  c('final', 'quieter', 'Make it quieter.', { type: 'volume', exact: 'down' }),
  c('final', 'sound-off', 'Turn off the sound.', { type: 'volume', exact: 'mute' }),
  c('final', 'volume-30', 'Set the volume to 30.', { type: 'set_volume', exact: '30' }),
  c('final', 'flights', 'Search for flights to New York.', { type: 'web_search', words: ['flight', 'new york'] }),
  c('final', 'cake', 'Search for a chocolate cake recipe.', { type: 'web_search', words: ['chocolate', 'cake'] }),
  c('final', 'movies', 'Look up movie times for tonight.', { type: 'web_search', words: ['movie'] }),
  c('final', 'news', "Search for today's news.", { type: 'web_search', words: ['news'] }),
  c('final', 'late', 'Type I will be late.', { type: 'type_text', exact: 'i will be late' }),
  c('final', 'birthday', 'Write happy birthday.', { type: 'type_text', exact: 'happy birthday' }),
  c('final', 'email-teacher', 'Write an email to my teacher.', { type: 'draft_email', words: ['teacher'] }),
  c('final', 'email-dinner', 'Write an email to Maria about dinner.', { type: 'draft_email', words: ['maria', 'dinner'] }),
  c('final', 'switch-notepad', 'Switch to Notepad.', { type: 'switch_window', words: ['notepad'] }),
  c('final', 'back', 'Go back.', { type: 'press_key', exact: 'go_back' }),
  c('final', 'scroll-up', 'Scroll up.', { type: 'press_key', exact: 'scroll_up' }),
  c('final', 'copy', 'Copy this.', { type: 'press_key', exact: 'copy' }),
  c('final', 'paste', 'Paste it here.', { type: 'press_key', exact: 'paste' }),
  c('final', 'desktop', 'Show the desktop.', { type: 'press_key', exact: 'show_desktop' }),
  c('final', 'new-tab', 'Open a new tab.', { type: 'press_key', exact: 'new_tab' }),
  c('final', 'no-store', 'I went to the store yesterday.', null),
  c('final', 'no-delete', "Don't delete the file.", null),
  c('final', 'no-dog', 'My brother has a new dog.', null),
  c('final', 'no-how', 'How are you?', null),
  c('final', 'no-window', 'The window is open.', null),
  c('final', 'no-coffee', 'I like coffee in the morning.', null),
  c('final', 'no-door', 'She will not close the door.', null),
  c('final', 'no-movie', 'We watched a movie last night.', null)
]

/** Two signers for each sentence. The first two avatars only sign the tuning set; the other three only the final one. */
export const SIGNERS = { tune: ['default-male', 'default-female'], final: ['v2-subject-1', 'v2-subject-2', 'v2-subject-3'] } as const
export const CLIPS = CASES.flatMap((k, i) => {
  const who = SIGNERS[k.set]
  return [who[i % who.length]!, who[(i + 1) % who.length]!].map((avatar) => ({ ...k, avatar, clip: `${k.id}.${avatar}` }))
})

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim()

/** Every word the action carries, however it is stored. */
export function isRight(want: Case['want'], got: Action | null): boolean {
  if (!want || !got) return want === null && got === null
  // Google and the like are a website and an installed app, and "open" starts either.
  const opens = ['open_app', 'open_website']
  if (want.type !== got.type && !(opens.includes(want.type) && opens.includes(got.type))) return false
  const { type: _, ...rest } = got as Action & Record<string, unknown>
  const said = words(Object.values(rest).join(' '))
  if (want.type === 'close_window' && !want.words) return said === '' || said === 'window'
  if (want.exact !== undefined) return said === words(want.exact)
  return (want.words ?? []).every((w) => said.includes(w))
}
