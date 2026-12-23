import { beforeEach, describe, expect, it } from 'vitest'
import type { Action } from '@shared/actions'
import { createExecutor } from './executor'
import type { Desktop, OpenWindow } from './windows/desktop'

const notepad: OpenWindow = { id: 1n, title: 'Untitled - Notepad', program: 'Notepad' }
const chrome: OpenWindow = { id: 2n, title: 'Notepad tips - Google Chrome', program: 'chrome' }
const chrome2: OpenWindow = { id: 3n, title: 'YouTube - Google Chrome', program: 'chrome' }

let log: string[]
let open: OpenWindow[]
let sound: { level: number; muted: boolean }
let desktop: Desktop
let options: { focusWorks: boolean; blocked: bigint[]; typed: number | null; launchOpens: OpenWindow | null; closeWorks: boolean }

beforeEach(() => {
  log = []
  open = [notepad, chrome]
  sound = { level: 40, muted: false }
  options = { focusWorks: true, blocked: [], typed: null, launchOpens: null, closeWorks: true }
  desktop = {
    windows: () => [...open],
    isOpen: (id) => open.some((w) => w.id === id),
    canControl: (id) => !options.blocked.includes(id),
    focus: async (id) => (log.push(`focus ${id}`), options.focusWorks),
    close: (id) => {
      log.push(`close ${id}`)
      if (options.closeWorks) open = open.filter((w) => w.id !== id)
    },
    type: async (id, text) => (log.push(`type ${id} ${text}`), options.typed ?? text.length),
    press: async (k) => void log.push(`press ${k}`),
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
    openUrl: async (u) => void log.push(`url ${u}`)
  }
})

const target = { id: 1n, title: 'Untitled - Notepad' }
const prep = (action: Action, t: typeof target | null = target) =>
  createExecutor({ desktop, searchEngine: () => 'google', wait: async () => undefined }).prepare(action, t)
async function run(action: Action, t: typeof target | null = target) {
  const p = await prep(action, t)
  if (!p.ok) throw new Error(p.message)
  return { p, r: await p.run() }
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
    await r.undo!.run()
    expect(log).toEqual(['launch Word', 'close 9'])
  })
  it('offers no undo when no new window shows up', async () => {
    const { r } = await run({ type: 'open_app', app: 'word' })
    expect(r.undo).toBeUndefined()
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
    expect(p.ok && (await p.run())).toMatchObject({ ok: false })
    expect(log).toEqual([])
  })
  it('presses keys in the window, and Win+D without one', async () => {
    await run({ type: 'press_key', key: 'copy' })
    await run({ type: 'press_key', key: 'show_desktop' }, null)
    expect(log).toEqual(['focus 1', 'press copy', 'press show_desktop'])
  })
})

describe('windows', () => {
  it('prefers the program name over a word in a title', async () => {
    const { p } = await run({ type: 'close_window', target: 'Notepad' })
    expect(p).toMatchObject({ title: 'Close Untitled - Notepad', targetWindow: 'Untitled - Notepad' })
    expect(log).toEqual(['close 1'])
  })
  it('switches to the most recent of several, and undo goes back', async () => {
    open = [notepad, chrome2, chrome]
    const { r } = await run({ type: 'switch_window', target: 'chrome' })
    await r.undo!.run()
    expect(log).toEqual(['focus 3', 'focus 1'])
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
    await r.undo!.run()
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
