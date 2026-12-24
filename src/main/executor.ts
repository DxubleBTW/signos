import { describeAction, FOLDER_NAMES, PAGES } from '@engine/describe'
import { isSafeToOpen } from '@engine/files'
import { goodMatches } from '@engine/match'
import { siteUrl, isKnownSite } from '@engine/sites'
import { plain } from '@engine/text'
import { GLOBAL_KEYS, type Action, type SearchPlace } from '@shared/actions'
import type { Settings } from '@shared/settings'
import type { Prepared, RunResult, TargetWindow } from './controller'
import type { Desktop, InstalledApp, OpenWindow } from './windows/desktop'

const SEARCH: Record<Settings['searchEngine'], string> = {
  google: 'https://www.google.com/search',
  bing: 'https://www.bing.com/search',
  duckduckgo: 'https://duckduckgo.com/'
}
const INSIDE: Record<SearchPlace, [string, string, string?]> = {
  youtube: ['https://www.youtube.com/results', 'search_query'],
  maps: ['https://www.google.com/maps/search/?api=1', 'query'],
  directions: ['https://www.google.com/maps/dir/?api=1', 'destination'],
  images: ['https://www.google.com/search?udm=2', 'q'],
  wikipedia: ['https://en.wikipedia.org/w/index.php', 'search'],
  amazon: ['https://www.amazon.com/s', 'k'],
  netflix: ['https://www.netflix.com/search', 'q']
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
const failed = (message: string): RunResult => ({ ok: false, message })
const STOPPED = failed('Stopped, so nothing was done.')
const KEYS_HELD = failed('A Ctrl, Alt, Shift or Windows key is held down, so nothing was done. Let go of it, then try again.')

/** Finds the real app, window or file first, so the user agrees to that and not to a word. */
export function createExecutor({ desktop, searchEngine, wait }: ExecutorDeps) {
  const windowNames = (w: OpenWindow) => [w.program, w.title.split(/ [-–—] /).at(-1) ?? '', w.title]

  function ready(action: Action, run: (signal: AbortSignal) => Promise<RunResult>, w: OpenWindow | null = null): Prepared {
    const targetWindow = w?.title ?? null
    return { ok: true, ...describeAction(action, targetWindow), targetWindow, program: w?.program ?? null, run: async (signal) => (signal.aborted ? STOPPED : run(signal)) }
  }

  /** The window as it is now, if it still is what the user was shown. Windows can give an old number to a new window. */
  const stillThere = (w: OpenWindow) => desktop.windows().find((x) => x.id === w.id && x.program === w.program && steady(x.title) === steady(w.title)) ?? null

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
      // Another app can open a window at the same moment. Closing that one would be wrong.
      const isNew = () => desktop.windows().filter((w) => !before.has(w.id) && belongsTo(picked, w))
      await until(() => isNew().length > 0, 50)
      const opened = isNew()
      const message = `Opened ${picked.name}.`
      if (opened.length !== 1) return { ok: true, message }
      const w = opened[0]!
      return {
        ok: true,
        message,
        undo: {
          title: `Close ${w.title}`,
          needsYes: true,
          warnings: ['Unsaved work in this window may be lost.'],
          run: async (signal) => {
            if (signal.aborted) return STOPPED
            if (!stillThere(w)) return failed('That window is closed or shows something else now, so SignOS left it alone.')
            desktop.close(w.id)
            return { ok: true, message: `Closed ${picked.name}.` }
          }
        }
      }
    })
  }

  function belongsTo(app: InstalledApp, w: OpenWindow): boolean {
    const file = app.id.split('\\').at(-1)!.replace(/\.exe$/i, '')
    return file.toLowerCase() === w.program.toLowerCase() || goodMatches(app.name, [w], windowNames).length > 0
  }

  /** Runs `act` in the window the user was in, but only if it is still that window and really in front. */
  function inWindow(action: Action, target: TargetWindow | null, act: (w: OpenWindow, signal: AbortSignal) => Promise<RunResult>): Prepared {
    const w = currentTarget(target)
    if (!w) return no(target ? 'The window you were using is closed.' : 'Click the window you want to use first, then sign again.')
    if (!desktop.canControl(w.id)) return no(`Windows does not let SignOS control "${w.title}" because it runs as administrator.`)
    return ready(
      action,
      async (signal) => {
        const keysUp = await desktop.keysUp(signal)
        if (signal.aborted) return STOPPED
        if (!keysUp) return KEYS_HELD
        if (!currentTarget(w)) return failed('That window closed first, so nothing was done.')
        const changed = failed('That window changed after you saw the action, so nothing was done. Sign it again.')
        if (!stillThere(w)) return changed
        const inFront = await desktop.focus(w.id, signal)
        if (signal.aborted) return STOPPED
        if (!inFront) return failed(`"${w.title}" could not be brought to the front, so nothing was done.`)
        return stillThere(w) ? act(w, signal) : changed
      },
      w
    )
  }

  const notPressed = (signal: AbortSignal) => (signal.aborted ? STOPPED : failed('Another window came to the front or a key was held down, so nothing was pressed.'))

  const undoInWindow = (w: OpenWindow): RunResult['undo'] => ({
    title: `Press Ctrl+Z in ${w.title}`,
    needsYes: true,
    warnings: ['Ctrl+Z may take back more than the last step.'],
    run: async (signal) => {
      const keysUp = await desktop.keysUp(signal)
      if (signal.aborted) return STOPPED
      if (!keysUp) return KEYS_HELD
      const inFront = desktop.isOpen(w.id) && (await desktop.focus(w.id, signal))
      if (signal.aborted) return STOPPED
      if (!inFront) return failed('That window could not be reached.')
      return (await desktop.press('undo', w.id, signal)) ? { ok: true, message: 'Pressed Ctrl+Z.' } : notPressed(signal)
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
          run: async (signal) => {
            if (signal.aborted) return STOPPED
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
        const [address, name] = action.place ? INSIDE[action.place] : [SEARCH[searchEngine()], 'q']
        const url = new URL(address)
        url.searchParams.set(name, action.query)
        return ready(action, async () => {
          await desktop.openUrl(url.href)
          return { ok: true, message: action.place === 'directions' ? 'The directions are open in your browser.' : 'The search is open in your browser.' }
        })
      }
      case 'type_text':
        return inWindow(action, target, async (w, signal) => {
          const count = await desktop.type(w.id, action.text, signal)
          if (count < action.text.length) {
            const why = signal.aborted ? 'Stopped' : 'Another window came to the front or a key was held down'
            // Without any typed text, Ctrl+Z would take back the user's own work.
            return count === 0
              ? failed(signal.aborted ? STOPPED.message : `${why}, so nothing was typed.`)
              : { ...failed(`${why}, so only part of the text was typed.`), undo: undoInWindow(w) }
          }
          return { ok: true, message: `Typed into ${w.title}.`, undo: undoInWindow(w) }
        })
      case 'press_key': {
        const { key } = action
        if (GLOBAL_KEYS.has(key)) {
          const pressed = async (signal: AbortSignal, message: string): Promise<RunResult> => {
            const keysUp = await desktop.keysUp(signal)
            if (!keysUp && !signal.aborted) return KEYS_HELD
            return (await desktop.press(key, null, signal)) ? { ok: true, message } : notPressed(signal)
          }
          return ready(action, async (signal) => {
            const result = await pressed(signal, key === 'show_desktop' ? 'Showing the desktop.' : key === 'screenshot' ? 'The screenshot is in Pictures, in the folder Screenshots.' : `${describeAction(action, null).title}: done.`)
            if (!result.ok || key !== 'show_desktop') return result
            return { ...result, undo: { title: 'Bring the windows back', needsYes: false, warnings: [], run: (again) => pressed(again, 'The windows are back.') } }
          })
        }
        return inWindow(action, target, async (w, signal) => {
          if (!(await desktop.press(key, w.id, signal))) return notPressed(signal)
          return { ok: true, message: `${describeAction(action, null).title}: done in ${w.title}.`, ...((key === 'paste' || key === 'cut') && { undo: undoInWindow(w) }) }
        })
      }
      case 'switch_window': {
        const from = currentTarget(target)
        const fits = goodMatches(action.target, desktop.windows(), windowNames)
        // Nobody asks to switch to the window they are in, so that one is not a rival.
        const found = fits.length > 1 ? fits.filter((w) => w.id !== from?.id) : fits
        const w = found[0]
        if (!w) return no(`No open window fits "${action.target}".`)
        if (found.length > 1) return no(`More than one window fits "${action.target}": ${[...new Set(found.map((x) => x.title))].slice(0, 3).join(', ')}. Use more of the name.`)
        return ready({ type: 'switch_window', target: w.title }, async (signal) => {
          const inFront = await desktop.focus(w.id, signal)
          if (!inFront) return signal.aborted ? STOPPED : failed(`"${w.title}" could not be brought to the front.`)
          return {
            ok: true,
            message: `Switched to ${w.title}.`,
            ...(from &&
              from.id !== w.id && {
                undo: {
                  title: `Go back to ${from.title}`,
                  needsYes: false,
                  warnings: [],
                  run: async (signal) => ((await desktop.focus(from.id, signal)) ? { ok: true, message: `Back in ${from.title}.` } : { ok: false, message: 'That window could not be reached.' })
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
            if (!desktop.isOpen(w.id)) return failed('That window is already closed.')
            if (!stillThere(w)) return failed('That window changed after you saw the question, so SignOS left it open. Sign it again.')
            desktop.close(w.id)
            const gone = await until(() => !desktop.isOpen(w.id), 20)
            return { ok: true, message: gone ? `Closed ${w.title}.` : `${w.title} is still open. It may be asking you something.` }
          },
          w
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
      case 'click': {
        const w = currentTarget(target)
        if (!w || !desktop.canControl(w.id)) return inWindow(action, target, async () => STOPPED)
        const found = goodMatches(action.name, await desktop.controls(w.id), (c) => [c.name])
        const c = found[0]
        if (!c) return no(`Nothing called "${action.name}" can be pressed in ${w.title}. Use the name you see on the screen.`)
        if (found.length > 1) {
          const names = [...new Set(found.map((x) => x.name))]
          return no(names.length > 1 ? `More than one thing fits "${action.name}": ${names.slice(0, 3).join(', ')}. Use the full name.` : `${found.length} things are called "${c.name}" there, so nothing was pressed.`)
        }
        return inWindow({ type: 'click', name: c.name }, target, async (_, signal) => {
          const pressed = await desktop.pressControl(w.id, c)
          if (pressed) return { ok: true, message: `Pressed "${c.name}".` }
          return signal.aborted ? STOPPED : failed(`"${c.name}" is not there any more, so nothing was pressed.`)
        })
      }
      case 'open_settings':
        return ready(action, async () => {
          await desktop.openSettings(action.page)
          return { ok: true, message: `Opened the ${PAGES[action.page]} settings.` }
        })
      case 'open_folder':
        return ready(action, async () =>
          (await desktop.openFolder(action.folder)) ? { ok: true, message: `Opened the ${FOLDER_NAMES[action.folder]} folder.` } : failed(`Windows could not open the ${FOLDER_NAMES[action.folder]} folder.`)
        )
      case 'undo':
        return no('There is nothing to undo.')
    }
  }

  return { prepare: prepareAction }
}
