import { describeAction } from '@engine/describe'
import { isSafeToOpen } from '@engine/files'
import { goodMatches } from '@engine/match'
import { siteUrl, isKnownSite } from '@engine/sites'
import { plain } from '@engine/text'
import type { Action } from '@shared/actions'
import type { Settings } from '@shared/settings'
import type { Prepared, RunResult, TargetWindow } from './controller'
import type { Desktop, OpenWindow } from './windows/desktop'

const SEARCH: Record<Settings['searchEngine'], string> = {
  google: 'https://www.google.com/search',
  bing: 'https://www.bing.com/search',
  duckduckgo: 'https://duckduckgo.com/'
}
const APP_SHORT_NAMES: Record<string, string> = {
  'vs code': 'Visual Studio Code',
  vscode: 'Visual Studio Code',
  files: 'File Explorer',
  explorer: 'File Explorer',
  edge: 'Microsoft Edge',
  'command line': 'Command Prompt'
}
const ADDRESS = /^[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i

export interface ExecutorDeps {
  desktop: Desktop
  searchEngine(): Settings['searchEngine']
  wait(ms: number): Promise<void>
}

/** A title without its unsaved mark or unread count, which change by themselves. */
const steady = (title: string) => title.replace(/^(?:[*●]|\(\d+\+?\))\s*/, '')

const no = (message: string): Prepared => ({ ok: false, message })

/** Finds the real app, window or file first, so the user agrees to that and not to a word. */
export function createExecutor({ desktop, searchEngine, wait }: ExecutorDeps) {
  const windowNames = (w: OpenWindow) => [w.program, w.title.split(/ [-–—] /).at(-1) ?? '', w.title]

  function ready(action: Action, run: () => Promise<RunResult>, targetWindow: string | null = null): Prepared {
    return { ok: true, ...describeAction(action, targetWindow), targetWindow, run }
  }

  function currentTarget(target: TargetWindow | null): OpenWindow | null {
    return desktop.windows().find((w) => w.id === target?.id) ?? null
  }

  /** Waits for a condition, checking every 100 ms. */
  async function until(done: () => boolean, tries: number): Promise<boolean> {
    for (let i = 0; i < tries; i++) {
      if (done()) return true
      await wait(100)
    }
    return done()
  }

  function website(site: string): Prepared {
    const url = siteUrl(site)
    if (!url) return no(`"${site}" does not look like a website SignOS can open.`)
    return ready({ type: 'open_website', site }, async () => {
      await desktop.openUrl(url)
      return { ok: true, message: `Opened ${site} in your browser.` }
    })
  }

  async function app(name: string): Promise<Prepared> {
    const wanted = APP_SHORT_NAMES[plain(name)] ?? name
    const find = async (refresh: boolean) => goodMatches(wanted, await desktop.apps({ refresh }), (a) => [a.name])
    let found = await find(false)
    if (!found.length && !isKnownSite(name)) found = await find(true)
    if (!found.length) return isKnownSite(name) ? website(name) : no(`No app called "${name}" was found on this PC.`)
    if (found.length > 1) return no(`More than one app fits "${name}": ${found.slice(0, 3).map((a) => a.name).join(', ')}. Use the full name.`)
    const picked = found[0]!
    return ready({ type: 'open_app', app: picked.name }, async () => {
      const before = new Set(desktop.windows().map((w) => w.id))
      desktop.launch(picked)
      const isNew = () => desktop.windows().filter((w) => !before.has(w.id))
      await until(() => isNew().length > 0, 50)
      const opened = isNew()
      const message = `Opened ${picked.name}.`
      if (opened.length !== 1) return { ok: true, message }
      const { id, title } = opened[0]!
      return {
        ok: true,
        message,
        undo: {
          title: `Close ${title}`,
          needsYes: true,
          warnings: ['Unsaved work in this window may be lost.'],
          run: async () => {
            desktop.close(id)
            return { ok: true, message: `Closed ${picked.name}.` }
          }
        }
      }
    })
  }

  /** Runs `act` in the window the user was in, but only if it is still that window and really in front. */
  function inWindow(action: Action, target: TargetWindow | null, act: (w: OpenWindow) => Promise<RunResult>): Prepared {
    const w = currentTarget(target)
    if (!w) return no(target ? 'The window you were using is closed.' : 'Click the window you want to use first, then sign again.')
    if (!desktop.canControl(w.id)) return no(`Windows does not let SignOS control "${w.title}" because it runs as administrator.`)
    return ready(
      action,
      async () => {
        const now = currentTarget(w)
        if (!now) return { ok: false, message: 'That window closed first, so nothing was done.' }
        if (steady(now.title) !== steady(w.title)) return { ok: false, message: 'That window changed after you saw the action, so nothing was done. Sign it again.' }
        if (!(await desktop.focus(w.id))) return { ok: false, message: `"${w.title}" could not be brought to the front, so nothing was done.` }
        return act(w)
      },
      w.title
    )
  }

  const undoInWindow = (w: OpenWindow): RunResult['undo'] => ({
    title: `Press Ctrl+Z in ${w.title}`,
    needsYes: true,
    warnings: ['Ctrl+Z may take back more than the last step.'],
    run: async () => {
      if (!desktop.isOpen(w.id) || !(await desktop.focus(w.id))) return { ok: false, message: 'That window could not be reached.' }
      await desktop.press('undo')
      return { ok: true, message: 'Pressed Ctrl+Z.' }
    }
  })

  function sound(action: Action, change: () => void): Prepared {
    return ready(action, async () => {
      const before = desktop.volume()
      change()
      const now = desktop.volume()
      return {
        ok: true,
        message: now.muted ? 'The sound is off.' : `Volume is ${now.level} percent.`,
        undo: {
          title: before.muted ? 'Mute the sound again' : `Set the volume back to ${before.level} percent`,
          needsYes: false,
          warnings: [],
          run: async () => {
            desktop.setVolume(before.level)
            desktop.setMuted(before.muted)
            return { ok: true, message: before.muted ? 'The sound is off again.' : `Volume is back at ${before.level} percent.` }
          }
        }
      }
    })
  }

  async function prepareAction(action: Action, target: TargetWindow | null): Promise<Prepared> {
    switch (action.type) {
      case 'open_app':
        return app(action.app)
      case 'open_website':
        return website(action.site)
      case 'web_search': {
        const url = new URL(SEARCH[searchEngine()])
        url.searchParams.set('q', action.query)
        return ready(action, async () => {
          await desktop.openUrl(url.href)
          return { ok: true, message: 'The search is open in your browser.' }
        })
      }
      case 'type_text':
        return inWindow(action, target, async (w) => {
          const count = await desktop.type(w.id, action.text)
          if (count < action.text.length) return { ok: false, message: 'Another window came to the front, so only part of the text was typed.', undo: undoInWindow(w) }
          return { ok: true, message: `Typed into ${w.title}.`, undo: undoInWindow(w) }
        })
      case 'press_key': {
        const { key } = action
        if (key === 'show_desktop') {
          return ready(action, async () => {
            await desktop.press(key)
            return {
              ok: true,
              message: 'Showing the desktop.',
              undo: { title: 'Bring the windows back', needsYes: false, warnings: [], run: async () => (await desktop.press(key), { ok: true, message: 'The windows are back.' }) }
            }
          })
        }
        return inWindow(action, target, async (w) => {
          await desktop.press(key)
          return { ok: true, message: `${describeAction(action, null).title}: done in ${w.title}.`, ...(key === 'paste' && { undo: undoInWindow(w) }) }
        })
      }
      case 'switch_window': {
        const w = goodMatches(action.target, desktop.windows(), windowNames)[0]
        if (!w) return no(`No open window fits "${action.target}".`)
        const from = currentTarget(target)
        return ready({ type: 'switch_window', target: w.title }, async () => {
          if (!(await desktop.focus(w.id))) return { ok: false, message: `"${w.title}" could not be brought to the front.` }
          return {
            ok: true,
            message: `Switched to ${w.title}.`,
            ...(from &&
              from.id !== w.id && {
                undo: {
                  title: `Go back to ${from.title}`,
                  needsYes: false,
                  warnings: [],
                  run: async () => ((await desktop.focus(from.id)) ? { ok: true, message: `Back in ${from.title}.` } : { ok: false, message: 'That window could not be reached.' })
                }
              })
          }
        })
      }
      case 'close_window': {
        const found = action.target ? goodMatches(action.target, desktop.windows(), windowNames) : [currentTarget(target)].filter((w) => w !== null)
        if (!found.length) return no(action.target ? `No open window fits "${action.target}".` : 'SignOS cannot tell which window to close. Say its name.')
        const w = found.find((x) => x.id === target?.id) ?? found[0]!
        if (found.length > 1 && w.id !== target?.id) return no(`${found.length} windows fit "${action.target}". Click the one to close, then sign it again.`)
        return ready(
          { type: 'close_window', target: w.title },
          async () => {
            if (!desktop.isOpen(w.id)) return { ok: false, message: 'That window is already closed.' }
            desktop.close(w.id)
            const gone = await until(() => !desktop.isOpen(w.id), 20)
            return { ok: true, message: gone ? `Closed ${w.title}.` : `${w.title} is still open. It may be asking you something.` }
          },
          w.title
        )
      }
      case 'volume': {
        const { level } = desktop.volume()
        return sound(action, () => {
          if (action.change === 'mute') return desktop.setMuted(true)
          desktop.setMuted(false)
          if (action.change !== 'unmute') desktop.setVolume(Math.min(100, Math.max(0, level + (action.change === 'up' ? 10 : -10))))
        })
      }
      case 'set_volume':
        return sound(action, () => {
          desktop.setMuted(false)
          desktop.setVolume(action.level)
        })
      case 'open_file': {
        const files = (await desktop.files()).filter((f) => isSafeToOpen(f.name))
        const found = goodMatches(action.name, files, (f) => [f.name, f.name.replace(/\.[^.]+$/, '')])
        if (!found.length) return no(`No document, picture or video called "${action.name}" was found in your folders.`)
        if (found.length > 1) return no(`${found.length} files fit "${action.name}": ${[...new Set(found.map((f) => f.name))].slice(0, 3).join(', ')}. Use the full name.`)
        const file = found[0]!
        return ready({ type: 'open_file', name: file.name }, async () =>
          (await desktop.openFile(file.path)) ? { ok: true, message: `Opened ${file.name}.` } : { ok: false, message: `Windows could not open ${file.name}.` }
        )
      }
      case 'draft_email': {
        const address = action.to && ADDRESS.test(action.to) ? action.to : ''
        const parts = [
          action.subject && `subject=${encodeURIComponent(action.subject)}`,
          action.body && `body=${encodeURIComponent(action.body.replace(/\r?\n/g, '\r\n'))}`
        ].filter(Boolean)
        return ready(action, async () => {
          await desktop.openUrl(`mailto:${address}${parts.length ? `?${parts.join('&')}` : ''}`)
          return { ok: true, message: `Your email app has the draft. It is not sent.${action.to && !address ? ` Add the address for ${action.to}.` : ''}` }
        })
      }
      case 'undo':
        return no('There is nothing to undo.')
    }
  }

  return { prepare: prepareAction }
}
