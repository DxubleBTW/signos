import { GLOBAL_KEYS, type Action } from '@shared/actions'

/** The pretend PC. Plain data in, plain data out, so every step can be tested. */

export type AppName = 'Notepad' | 'Chrome' | 'Calculator' | 'Mail' | 'Paint' | 'Settings' | 'File Explorer'
export interface Win {
  app: AppName
  title: string
  /** What is in it: typed text, a page, a draft. */
  text: string
}
export interface Desktop {
  /** The last one is in front. */
  windows: Win[]
  volume: number
  muted: boolean
  /** The desktop is showing and every window is down. */
  bare: boolean
  copied: string
  before: Desktop | null
}
export interface Ran {
  ok: boolean
  message: string
  desktop: Desktop
}

const APPS: Record<string, AppName> = {
  notepad: 'Notepad',
  chrome: 'Chrome',
  'google chrome': 'Chrome',
  browser: 'Chrome',
  calculator: 'Calculator',
  mail: 'Mail',
  email: 'Mail',
  paint: 'Paint',
  settings: 'Settings',
  'file explorer': 'File Explorer',
  files: 'File Explorer'
}
/** A shopping list is open, so there is something to close. */
export const LIST: Win = { app: 'Notepad', title: 'Shopping list - Notepad', text: '' }
export const START: Desktop = { windows: [LIST], volume: 40, muted: false, bare: false, copied: '', before: null }

export const front = (d: Desktop): Win | null => (d.bare ? null : (d.windows.at(-1) ?? null))
const appOf = (name: string) => APPS[name.trim().toLowerCase().replace(/^(?:the|my) /, '')]
const find = (d: Desktop, name: string): Win | undefined => {
  const app = appOf(name)
  return d.windows.findLast((w) => (app ? w.app === app : w.title.toLowerCase().includes(name.toLowerCase())))
}

/** Does one action to the pretend PC. The messages are the ones the app shows. */
export function run(d: Desktop, action: Action): Ran {
  const keep = { ...d, before: null }
  const ok = (message: string, next: Partial<Desktop>): Ran => ({ ok: true, message, desktop: { ...d, ...next, before: keep } })
  const no = (message: string): Ran => ({ ok: false, message, desktop: d })
  const raise = (w: Win): Win[] => [...d.windows.filter((x) => x.app !== w.app), w]
  const write = (w: Win, text: string) => raise({ ...w, text })
  const top = front(d)

  switch (action.type) {
    case 'open_app': {
      const app = appOf(action.app)
      if (!app) return no(`This pretend PC has no app called ${action.app}.`)
      return ok(`Opened ${app}.`, { bare: false, windows: raise(d.windows.find((w) => w.app === app) ?? { app, title: app, text: '' }) })
    }
    case 'open_website':
      return ok(`Opened ${action.site} in your browser.`, { bare: false, windows: raise({ app: 'Chrome', title: `${action.site} - Chrome`, text: action.site }) })
    case 'web_search':
      return ok('The search is open in your browser.', { bare: false, windows: raise({ app: 'Chrome', title: `${action.query} - Chrome`, text: `Search: ${action.query}` }) })
    case 'draft_email': {
      const text = [`To: ${action.to ?? ''}`, action.subject && `Subject: ${action.subject}`, action.body].filter(Boolean).join('\n')
      return ok('Your email app has the draft. It is not sent.', { bare: false, windows: raise({ app: 'Mail', title: 'New message - Mail', text }) })
    }
    case 'type_text':
      if (!top) return no('No window is open to type in.')
      if (top.app !== 'Notepad' && top.app !== 'Mail') return no(`There is no place to type in ${top.title}. Try "open Notepad" first.`)
      return ok(`Typed into ${top.title}.`, { windows: write(top, top.text ? `${top.text} ${action.text}` : action.text) })
    case 'switch_window': {
      const w = find(d, action.target)
      return w ? ok(`Switched to ${w.title}.`, { bare: false, windows: raise(w) }) : no(`No open window is called ${action.target}.`)
    }
    case 'close_window': {
      const w = action.target ? find(d, action.target) : top
      if (!w) return no(action.target ? `No open window is called ${action.target}.` : 'No window is open.')
      // A closed window cannot be undone, in the app either.
      const closed = ok(`Closed ${w.title}.`, { windows: d.windows.filter((x) => x !== w) })
      return { ...closed, desktop: { ...closed.desktop, before: null } }
    }
    case 'volume': {
      if (action.change === 'mute') return ok('The sound is off.', { muted: true })
      const volume = Math.max(0, Math.min(100, d.volume + { up: 10, down: -10, unmute: 0 }[action.change]))
      return ok(`Volume is ${volume} percent.`, { volume, muted: false })
    }
    case 'set_volume':
      return ok(`Volume is ${action.level} percent.`, { volume: action.level, muted: false })
    case 'open_file':
      return no(`This pretend PC has no file called ${action.name}.`)
    case 'undo':
      return d.before ? { ok: true, message: 'The last action is undone.', desktop: { ...d.before, before: null } } : no('There is nothing to undo.')
    case 'open_settings':
      return ok('Settings is open.', { bare: false, windows: raise({ app: 'Settings', title: 'Settings', text: '' }) })
    case 'open_folder':
      return ok('Your folder is open.', { bare: false, windows: raise({ app: 'File Explorer', title: `${action.folder[0]!.toUpperCase()}${action.folder.slice(1)} - File Explorer`, text: '' }) })
    case 'click':
      return no(`${top ? top.title : 'This pretend PC'} has no button called ${action.name}.`)
    case 'press_key':
      if (GLOBAL_KEYS.has(action.key) && action.key !== 'show_desktop') return no('This pretend PC cannot do that. The app can.')
      if (action.key === 'show_desktop') return ok('Your desktop is showing.', { bare: true })
      if (!top) return no('No window is open for that.')
      if (action.key === 'copy') return ok(`Copied from ${top.title}.`, { copied: top.text })
      if (action.key === 'paste' && (top.app === 'Notepad' || top.app === 'Mail')) return ok(`Pasted into ${top.title}.`, { windows: write(top, top.text + d.copied) })
      return ok(`Sent to ${top.title}.`, {})
  }
}
