import { describe, expect, it } from 'vitest'
import { ActionSchema, FOLDERS, KEY_COMMANDS, SETTINGS_PAGES, type Action } from '@shared/actions'
import { describeAction } from './describe'
import { interpretWithRules } from './rules'
import { assess } from './safety'

const read = (s: string): Action | null => {
  const r = interpretWithRules(s)
  return r?.kind === 'action' ? r.action : null
}
const key = (k: (typeof KEY_COMMANDS)[number]): Action => ({ type: 'press_key', key: k })

describe('the wider list of commands', () => {
  it.each<[string, Action]>([
    ['Click Reply', { type: 'click', name: 'Reply' }],
    ['Click on the Subscribe button.', { type: 'click', name: 'Subscribe' }],
    ['Press the Sign in button', { type: 'click', name: 'Sign in' }],
    ['Choose the Dark mode checkbox', { type: 'click', name: 'Dark mode' }],
    ['Open Bluetooth settings', { type: 'open_settings', page: 'bluetooth' }],
    ['Open the wifi settings', { type: 'open_settings', page: 'wifi' }],
    ['Open my downloads', { type: 'open_folder', folder: 'downloads' }],
    ['Show me my pictures folder', { type: 'open_folder', folder: 'pictures' }],
    ['Open the documents folder', { type: 'open_folder', folder: 'documents' }],
    ['Play cooking videos on YouTube', { type: 'web_search', query: 'cooking videos', place: 'youtube' }],
    ['Directions to the airport', { type: 'web_search', query: 'the airport', place: 'directions' }],
    ['Search Amazon for headphones', { type: 'web_search', query: 'headphones', place: 'amazon' }],
    ['Move this to the left', key('snap_left')],
    ['Zoom in', key('zoom_in')],
    ['Make the text bigger', key('zoom_in')],
    ['Pause the video', key('play_pause')],
    ['Next song', key('next_track')],
    ['Next tab', key('next_tab')],
    ['Close this tab', key('close_tab')],
    ['Refresh the page', key('refresh')],
    ['Print this', key('print')],
    ['Next field', key('next_field')],
    ['Turn on live captions', key('live_captions')],
    ['Take a screenshot', key('screenshot')],
    ['Lock the computer', key('lock')],
    ['Minimize the window', key('minimize')],
    ['Please delete this', key('delete')],
    ['Go to the top of the page', key('page_top')]
  ])('%s', (sentence, action) => expect(read(sentence)).toEqual(action))

  it.each([
    "Don't click Send", 'Do not lock the computer', 'I took a screenshot yesterday', 'Click here', 'Press it', 'Press enterprise', 'Click Send and then close Notepad',
    'He plays the next song', 'Print the money', 'My sister moved to the left', 'Delete all my files', 'Cut the cake', 'The next tab is mine', 'Open the door settings'
  ])('does nothing for: %s', (sentence) => expect(read(sentence)).toBeNull())

  it('asks before anything that can lose, send or lock', () => {
    const asks = KEY_COMMANDS.filter((k) => assess(key(k), { by: 'rules', targetWindow: 'Notepad' }).needsYes)
    expect(asks).toEqual(['paste', 'delete', 'backspace', 'save', 'print', 'enter', 'close_tab', 'lock'])
    expect(assess({ type: 'click', name: 'Buy now' }, { by: 'rules', targetWindow: 'Shop' }).needsYes).toBe(true)
  })
  it('has words for every key, page and folder', () => {
    const all: Action[] = [...KEY_COMMANDS.map(key), ...SETTINGS_PAGES.map((page): Action => ({ type: 'open_settings', page })), ...FOLDERS.map((folder): Action => ({ type: 'open_folder', folder }))]
    const titles = all.map((a) => describeAction(ActionSchema.parse(a), 'Notepad'))
    for (const t of titles) expect(t.title + t.question).not.toMatch(/undefined|_/)
    expect(new Set(titles.map((t) => t.title)).size).toBe(all.length)
  })
})
