import { beforeEach, describe, expect, it } from 'vitest'
import type { Action } from '@shared/actions'
import { createExecutor } from './executor'
import type { Control, Desktop, OpenWindow } from './windows/desktop'

const notepad: OpenWindow = { id: 1n, title: 'Untitled - Notepad', program: 'Notepad' }
const chrome: OpenWindow = { id: 2n, title: 'Notepad tips - Google Chrome', program: 'chrome' }
const chrome2: OpenWindow = { id: 3n, title: 'YouTube - Google Chrome', program: 'chrome' }

let log: string[]
let open: OpenWindow[]
let sound: { level: number; muted: boolean }
let desktop: Desktop
let options: { focusWorks: boolean; blocked: bigint[]; typed: number | null; launchOpens: OpenWindow | null; closeWorks: boolean; keysHeld: boolean; pressWorks: boolean; controls: Control[]; during: (what: string) => void }
let stop: AbortController

beforeEach(() => {
  log = []
  open = [notepad, chrome]
  sound = { level: 40, muted: false }
  options = { focusWorks: true, blocked: [], typed: null, launchOpens: null, closeWorks: true, keysHeld: false, pressWorks: true, controls: [], during: () => undefined }
  stop = new AbortController()
  desktop = {
    windows: () => [...open],
    isOpen: (id) => open.some((w) => w.id === id),
    canControl: (id) => !options.blocked.includes(id),
    keysUp: async () => (options.during('keys'), !options.keysHeld),
    focus: async (id) => (log.push(`focus ${id}`), options.during('focus'), options.focusWorks),
    close: (id) => {
      log.push(`close ${id}`)
      if (options.closeWorks) open = open.filter((w) => w.id !== id)
    },
    type: async (id, text) => (log.push(`type ${id} ${text}`), options.typed ?? text.length),
    press: async (k, id) => (log.push(`press ${k} in ${id}`), options.pressWorks),
    volume: () => ({ ...sound }),
    setVolume: (level) => void (sound.level = level),
    setMuted: (m) => void (sound.muted = m),
    apps: async () => [
      { name: 'Google Chrome', id: 'Chrome' },
      { name: 'Notepad', id: 'NP' },
      { name: 'Visual Studio Code', id: 'Code' },
      { name: 'Word', id: 'Word' }
    ],
    launch: (app) => {
      log.push(`launch ${app.id}`)
      if (options.launchOpens) open = [options.launchOpens, ...open]
    },
    files: async () => [
      { name: 'budget 2026.xlsx', path: 'C:\\d\\budget 2026.xlsx' },
      { name: 'notes.txt', path: 'C:\\d\\notes.txt' },
      { name: 'notes.txt', path: 'C:\\e\\notes.txt' },
      { name: 'setup.exe', path: 'C:\\d\\setup.exe' }
    ],
    openFile: async (p) => (log.push(`open ${p}`), true),
    openUrl: async (u) => void log.push(`url ${u}`),
    openSettings: async (page) => void log.push(`settings ${page}`),
    openFolder: async (folder) => (log.push(`folder ${folder}`), true),
    controls: async (id) => (log.push(`look in ${id}`), options.controls),
    pressControl: async (id, c) => (log.push(`click ${c.name} in ${id}`), options.pressWorks)
  }
})

const target = { id: 1n, title: 'Untitled - Notepad' }
const prep = (action: Action, t: typeof target | null = target) =>
  createExecutor({ desktop, searchEngine: () => 'google', wait: async () => undefined }).prepare(action, t)
async function run(action: Action, t: typeof target | null = target) {
  const p = await prep(action, t)
  if (!p.ok) throw new Error(p.message)
  return { p, r: await p.run(stop.signal) }
}

describe('apps', () => {
  it('names the real app before opening it', async () => {
    const p = await prep({ type: 'open_app', app: 'chrome' })
    expect(p).toMatchObject({ ok: true, title: 'Open Google Chrome', question: 'Open Google Chrome?' })
    expect(log).toEqual([])
  })
  it('opens it, and undo closes only the new window', async () => {
    options.launchOpens = { id: 9n, title: 'Document1 - Word', program: 'WINWORD' }
    const { r } = await run({ type: 'open_app', app: 'word' })
    expect(r).toMatchObject({ ok: true, message: 'Opened Word.', undo: { needsYes: true } })
    await r.undo!.run(stop.signal)
    expect(log).toEqual(['launch Word', 'close 9'])
  })
  it('offers no undo when no new window shows up', async () => {
    const { r } = await run({ type: 'open_app', app: 'word' })
    expect(r.undo).toBeUndefined()
  })
  it('offers no undo for a window that belongs to something else', async () => {
    options.launchOpens = { id: 9n, title: 'Update available', program: 'updater' }
    const { r } = await run({ type: 'open_app', app: 'word' })
    expect(r.undo).toBeUndefined()
  })
  it('undo leaves the window alone when it shows something else by then', async () => {
    options.launchOpens = { id: 9n, title: 'Document1 - Word', program: 'WINWORD' }
    const { r } = await run({ type: 'open_app', app: 'word' })
    open = open.map((w) => (w.id === 9n ? { ...w, title: 'Thesis - Word' } : w))
    expect(await r.undo!.run(stop.signal)).toMatchObject({ ok: false })
    expect(log).toEqual(['launch Word'])
  })
  it('knows common short names', async () => {
    expect(await prep({ type: 'open_app', app: 'VS Code' })).toMatchObject({ title: 'Open Visual Studio Code' })
  })
  it('opens the website when there is no such app', async () => {
    const { p } = await run({ type: 'open_app', app: 'YouTube' })
    expect(p.title).toBe('Open the website YouTube')
    expect(log).toEqual(['url https://www.youtube.com/'])
  })
  it('says so when nothing fits', async () => {
    expect(await prep({ type: 'open_app', app: 'Photoshop' })).toEqual({ ok: false, message: 'No app called "Photoshop" was found on this PC.' })
  })
})

describe('web', () => {
  it('searches with the words encoded', async () => {
    await run({ type: 'web_search', query: 'cats & dogs #1' })
    expect(log).toEqual(['url https://www.google.com/search?q=cats+%26+dogs+%231'])
  })
  it('refuses an address it cannot trust', async () => {
    expect((await prep({ type: 'open_website', site: 'localhost' })).ok).toBe(false)
  })
})

describe('typing and keys', () => {
  it('types into the window that was in use', async () => {
    const { p, r } = await run({ type: 'type_text', text: 'hello' })
    expect(p.targetWindow).toBe('Untitled - Notepad')
    expect(log).toEqual(['focus 1', 'type 1 hello'])
    expect(r.undo).toMatchObject({ needsYes: true })
  })
  it('will not type without a window', async () => {
    expect((await prep({ type: 'type_text', text: 'hello' }, null)).ok).toBe(false)
  })
  it('will not type into a window that closed or that cannot come to the front', async () => {
    options.focusWorks = false
    const { r } = await run({ type: 'type_text', text: 'hello' })
    expect(r.ok).toBe(false)
    open = []
    expect((await prep({ type: 'type_text', text: 'hello' })).ok).toBe(false)
    expect(log).toEqual(['focus 1'])
  })
  it('says when Windows blocks an administrator window', async () => {
    options.blocked = [1n]
    const p = await prep({ type: 'type_text', text: 'hello' })
    expect(p).toMatchObject({ ok: false })
    expect(!p.ok && p.message).toMatch(/administrator/)
  })
  it('reports text that only went in part way', async () => {
    options.typed = 2
    const { r } = await run({ type: 'type_text', text: 'hello' })
    expect(r).toMatchObject({ ok: false })
    expect(r.message).toMatch(/part/)
  })
  it('shows the current title, not the old one', async () => {
    open = [{ ...notepad, title: 'Command Prompt' }]
    expect(await prep({ type: 'type_text', text: 'x' })).toMatchObject({ targetWindow: 'Command Prompt' })
  })
  it('refuses to type if the window became something else after it was shown', async () => {
    const p = await prep({ type: 'type_text', text: 'x' })
    open = [{ ...notepad, title: 'Command Prompt' }]
    expect(p.ok && (await p.run(stop.signal))).toMatchObject({ ok: false })
    expect(log).toEqual([])
  })
  it('refuses to type if the window became something else while it came to the front', async () => {
    options.during = (what) => what === 'focus' && (open = [{ ...notepad, title: 'Command Prompt' }])
    const { r } = await run({ type: 'type_text', text: 'x' })
    expect(r.ok).toBe(false)
    expect(log).toEqual(['focus 1'])
  })
  it('presses keys in the window, and Win+D without one', async () => {
    await run({ type: 'press_key', key: 'copy' })
    await run({ type: 'press_key', key: 'show_desktop' }, null)
    expect(log).toEqual(['focus 1', 'press copy in 1', 'press show_desktop in null'])
  })
  it('says so when the key did not go in', async () => {
    options.pressWorks = false
    for (const key of ['copy', 'paste', 'show_desktop'] as const) {
      const { r } = await run({ type: 'press_key', key })
      expect(r).toMatchObject({ ok: false })
      expect(r.undo).toBeUndefined()
    }
  })
  it('does nothing and says why while a modifier key is held', async () => {
    options.keysHeld = true
    for (const action of [{ type: 'type_text', text: 'x' }, { type: 'press_key', key: 'copy' }, { type: 'press_key', key: 'show_desktop' }] as const) {
      const { r } = await run(action)
      expect(r.ok).toBe(false)
      expect(r.message).toMatch(/held down/)
    }
    expect(log).toEqual([])
  })
  it('offers no Ctrl+Z when nothing was typed', async () => {
    options.typed = 0
    const { r } = await run({ type: 'type_text', text: 'hello' })
    expect(r).toMatchObject({ ok: false, message: expect.stringMatching(/nothing was typed/) })
    expect(r.undo).toBeUndefined()
  })
  it('tells the program of the window, for the safety check', async () => {
    expect(await prep({ type: 'type_text', text: 'x' })).toMatchObject({ program: 'Notepad' })
  })
})

describe('stopping', () => {
  const actions: Action[] = [
    { type: 'open_app', app: 'word' },
    { type: 'open_website', site: 'YouTube' },
    { type: 'web_search', query: 'cats' },
    { type: 'type_text', text: 'hello' },
    { type: 'press_key', key: 'copy' },
    { type: 'press_key', key: 'show_desktop' },
    { type: 'switch_window', target: 'chrome' },
    { type: 'close_window' },
    { type: 'volume', change: 'up' },
    { type: 'set_volume', level: 5 },
    { type: 'open_file', name: 'budget' },
    { type: 'draft_email', to: 'Sam' }
  ]
  it.each(actions)('%o does nothing after a stop', async (action) => {
    stop.abort()
    const { r } = await run(action)
    expect(r).toEqual({ ok: false, message: 'Stopped, so nothing was done.' })
    expect(log).toEqual([])
    expect(sound.level).toBe(40)
  })
  it.each(['keys', 'focus'])('a stop during the wait for %s keeps the text and the key out', async (when) => {
    options.during = (what) => what === when && stop.abort()
    for (const action of [{ type: 'type_text', text: 'x' }, { type: 'press_key', key: 'enter' }] as const) {
      stop = new AbortController()
      const { r } = await run(action)
      expect(r).toMatchObject({ ok: false, message: 'Stopped, so nothing was done.' })
    }
    expect(log.filter((l) => !l.startsWith('focus'))).toEqual([])
  })
  it('a stop between chunks of typing says that only part went in', async () => {
    desktop.type = async () => (stop.abort(), 2)
    const { r } = await run({ type: 'type_text', text: 'hello' })
    expect(r).toMatchObject({ ok: false, message: 'Stopped, so only part of the text was typed.' })
    expect(r.undo).toBeDefined()
  })
  it('undo can be stopped too', async () => {
    const { r } = await run({ type: 'type_text', text: 'hello' })
    log = []
    options.during = (what) => what === 'focus' && stop.abort()
    expect((await r.undo!.run(stop.signal)).ok).toBe(false)
    expect(log).toEqual(['focus 1'])
  })
})

describe('windows', () => {
  it('prefers the program name over a word in a title', async () => {
    const { p } = await run({ type: 'close_window', target: 'Notepad' })
    expect(p).toMatchObject({ title: 'Close Untitled - Notepad', targetWindow: 'Untitled - Notepad' })
    expect(log).toEqual(['close 1'])
  })
  it('switches, and undo goes back', async () => {
    const { r } = await run({ type: 'switch_window', target: 'chrome' })
    await r.undo!.run(stop.signal)
    expect(log).toEqual(['focus 2', 'focus 1'])
  })
  it('will not guess which window to switch to, and names them', async () => {
    open = [notepad, chrome2, chrome]
    const p = await prep({ type: 'switch_window', target: 'chrome' })
    expect(p).toMatchObject({ ok: false })
    expect(!p.ok && p.message).toContain('YouTube - Google Chrome, Notepad tips - Google Chrome')
  })
  it('switches to the only other one when the window in use fits too', async () => {
    open = [chrome2, chrome, notepad]
    expect(await prep({ type: 'switch_window', target: 'chrome' }, { id: 3n, title: 'x' })).toMatchObject({ title: 'Switch to Notepad tips - Google Chrome' })
    open = [chrome2, chrome, { ...chrome, id: 4n, title: 'Maps - Google Chrome' }]
    expect(await prep({ type: 'switch_window', target: 'chrome' }, { id: 3n, title: 'x' })).toMatchObject({ ok: false })
  })
  it.each([{ title: 'Letter - Notepad' }, { program: 'other' }])('does not close a window that became %o after it was shown', async (change) => {
    const p = await prep({ type: 'close_window' })
    open = [{ ...notepad, ...change }, chrome]
    expect(p.ok && (await p.run(stop.signal))).toMatchObject({ ok: false })
    expect(log).toEqual([])
  })
  it('still closes a window that only got its unsaved mark', async () => {
    const p = await prep({ type: 'close_window' })
    open = [{ ...notepad, title: '*Untitled - Notepad' }, chrome]
    expect(p.ok && (await p.run(stop.signal))).toMatchObject({ ok: true })
  })
  it('will not guess which window to close', async () => {
    open = [notepad, chrome, chrome2]
    const p = await prep({ type: 'close_window', target: 'chrome' })
    expect(p).toMatchObject({ ok: false })
    expect(!p.ok && p.message).toMatch(/2 windows/)
  })
  it('closes the one in use when several match', async () => {
    open = [chrome2, chrome]
    expect(await prep({ type: 'close_window', target: 'chrome' }, { id: 2n, title: 'x' })).toMatchObject({ title: 'Close Notepad tips - Google Chrome' })
  })
  it('closes the window in use when none is named', async () => {
    await run({ type: 'close_window' })
    expect(log).toEqual(['close 1'])
  })
  it('tells the user when the window stays open to ask something', async () => {
    options.closeWorks = false
    const { r } = await run({ type: 'close_window' })
    expect(r.message).toMatch(/still open/)
  })
})

describe('sound', () => {
  it('changes in steps of 10 and can go back', async () => {
    const { r } = await run({ type: 'volume', change: 'up' })
    expect(sound.level).toBe(50)
    expect(r.message).toBe('Volume is 50 percent.')
    await r.undo!.run(stop.signal)
    expect(sound).toEqual({ level: 40, muted: false })
  })
  it('turning it up also turns off mute', async () => {
    sound = { level: 95, muted: true }
    await run({ type: 'volume', change: 'up' })
    expect(sound).toEqual({ level: 100, muted: false })
  })
  it('sets and mutes', async () => {
    await run({ type: 'set_volume', level: 0 })
    expect(sound.level).toBe(0)
    await run({ type: 'volume', change: 'mute' })
    expect(sound.muted).toBe(true)
  })
})

describe('files', () => {
  it('shows the real file name, then opens it', async () => {
    const { p } = await run({ type: 'open_file', name: 'budget' })
    expect(p.title).toBe('Open the file budget 2026.xlsx')
    expect(log).toEqual(['open C:\\d\\budget 2026.xlsx'])
  })
  it('does not guess between two files, and never sees programs', async () => {
    expect(await prep({ type: 'open_file', name: 'notes' })).toMatchObject({ ok: false })
    expect(await prep({ type: 'open_file', name: 'setup' })).toMatchObject({ ok: false })
  })
})

describe('email', () => {
  it('opens a draft and says that nothing was sent', async () => {
    const { r } = await run({ type: 'draft_email', to: 'sam@example.com', subject: 'Hi & bye', body: 'a\nb' })
    expect(log).toEqual(['url mailto:sam@example.com?subject=Hi%20%26%20bye&body=a%0D%0Ab'])
    expect(r.message).toMatch(/not sent/)
  })
  it('asks for the address when it only has a name', async () => {
    const { r } = await run({ type: 'draft_email', to: 'Sam' })
    expect(log).toEqual(['url mailto:'])
    expect(r.message).toMatch(/address for Sam/)
  })
  it('cannot smuggle in extra recipients', async () => {
    await run({ type: 'draft_email', to: 'a@b.com?bcc=c@d.com' })
    expect(log).toEqual(['url mailto:'])
  })
})

describe('buttons, settings and folders', () => {
  const [reply, all, send] = [{ name: 'Reply', id: '1.2' }, { name: 'Reply all', id: '1.3' }, { name: 'Send', id: '1.4' }]
  it('names the real button before it is pressed, and presses it in the window in use', async () => {
    options.controls = [reply, all, send]
    const { p, r } = await run({ type: 'click', name: 'send' })
    expect(p).toMatchObject({ ok: true, title: expect.stringContaining('Send') })
    expect(r).toEqual({ ok: true, message: 'Pressed "Send".' })
    expect(log.at(-1)).toBe('click Send in 1')
  })
  it('takes an exact name over a longer one', async () => {
    options.controls = [all, reply]
    expect((await run({ type: 'click', name: 'reply' })).r.ok).toBe(true)
    expect(log.at(-1)).toBe('click Reply in 1')
  })
  it('presses nothing when no button fits, or when several do', async () => {
    options.controls = [send, { ...send, id: '1.9' }]
    for (const name of ['Send', 'Delete']) expect((await prep({ type: 'click', name })).ok).toBe(false)
    expect(log.filter((l) => l.startsWith('click'))).toEqual([])
  })
  it('says so when the button is gone', async () => {
    options.controls = [send]
    options.pressWorks = false
    expect((await run({ type: 'click', name: 'Send' })).r).toMatchObject({ ok: false })
  })
  it('opens a settings page and a folder', async () => {
    await run({ type: 'open_settings', page: 'bluetooth' })
    await run({ type: 'open_folder', folder: 'downloads' })
    expect(log).toEqual(['settings bluetooth', 'folder downloads'])
  })
  it('searches inside a site', async () => {
    await run({ type: 'web_search', query: 'cats & dogs', place: 'youtube' })
    expect(log).toEqual(['url https://www.youtube.com/results?search_query=cats+%26+dogs'])
  })
})
