import { describeAction } from '@engine/describe'
import { createKnown, readExamples } from '@engine/examples'
import { createController, type Controller } from '@main/controller'
import { createServerClient } from '@main/serverClient'
import { ServerError } from '@main/serverError'
import { browserEnv } from '@realtime/browser'
import { loadHands } from '@realtime/hands'
import { startMedia } from '@realtime/session'
import type { MediaBridge, MediaCommand, MediaEvent } from '@shared/media'
import { defaultSettings } from '@shared/settings'
import { initialState, type AppState } from '@shared/state'
import { SERVER_URL } from '../links'
import { front, run, START, type Desktop } from '../sim/desktop'

/**
 * The app's own controller, call code and rules, in a web page. Only the edges are different:
 * actions run on the pretend desktop, and the access code stays in this tab.
 */

/** A page nobody looks at should not keep a paid call open. */
export const HIDDEN_LIMIT_MS = 20_000
const KEY = 'signos-code'

/** Session storage: it goes away with the tab, and no other site can read it. */
const code = {
  get: (): string | null => {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return memory
    }
  },
  set(next: string | null): void {
    memory = next
    try {
      if (next === null) sessionStorage.removeItem(KEY)
      else sessionStorage.setItem(KEY, next)
    } catch {
      // It then lasts until the page is reloaded.
    }
  }
}
let memory: string | null = null

export interface Live {
  app: AppState
  desktop: Desktop
  /** The code was checked by the server in this tab. */
  unlocked: boolean
  /** Why the last session ended or did not start. */
  problem: string | null
}

/** The app talks about Windows and its settings here. A web page needs its own words. */
const IN_A_PAGE: Record<string, string> = {
  camera_denied: 'The browser did not open the camera. Allow it in the address bar, or play a clip.',
  camera_missing: 'No camera was found. Plug one in, or play a clip.',
  camera_busy: 'Another app is using the camera. Close it, then try again.',
  clip_failed: 'That clip could not be played. Try another one.',
  bad_code: 'That access code is not right.',
  daily_limit: 'This code has reached its limit for today.',
  budget_reached: 'The shared budget for live tests is used up for now. The pretend desktop on the first page still works.',
  quota_exceeded: 'The shared budget for live tests is used up for now. The pretend desktop on the first page still works.',
  insufficient_credits: 'The shared budget for live tests is used up for now. The pretend desktop on the first page still works.',
  busy: 'The service is busy. Try again in a moment.',
  offline: 'This page could not reach the SignOS server. Check your connection, then try again.'
}
const says = (e: unknown): string => (e instanceof ServerError ? (IN_A_PAGE[e.code] ?? e.message) : IN_A_PAGE.offline!)

export function createLive(onChange: (live: Live) => void) {
  let live: Live = { app: initialState, desktop: START, unlocked: false, problem: null }
  let leaving = false
  let lastCode: string | null = null
  const change = (patch: Partial<Live>) => onChange((live = { ...live, ...patch }))

  const server = createServerClient({
    baseUrl: SERVER_URL,
    code: code.get,
    // A request that hangs up has to outlive the page.
    fetch: (url, init) => fetch(url, { ...init, referrerPolicy: 'no-referrer', keepalive: leaving })
  })

  // How the visitor signs what they said Yes to stays in memory, and goes away with the page.
  const keepNothing = { mine: [], save: () => undefined }
  let known = createKnown({ builtIn: [], ...keepNothing })
  let loading: Promise<void> | null = null
  /** The examples that come with the app. Without them the words still work. */
  const starters = () =>
    (loading ??= fetch('/media/signs.json')
      .then((r) => r.json())
      .then((json: unknown) => void (known = createKnown({ builtIn: readExamples(json), ...keepNothing })))
      .catch(() => void (loading = null)))

  let send: ((c: MediaCommand) => void) | null = null
  const bridge: MediaBridge = {
    onCommand(cb) {
      send = cb
      return () => void (send = null)
    },
    emit(e: MediaEvent) {
      if (e.type === 'error' && e.fatal) lastCode = e.code
      app.onMedia(e)
    }
  }
  const app: Controller = createController({
    settings: () => defaultSettings,
    hasAccess: () => code.get() !== null,
    server: {
      ...server,
      session: (req) =>
        server.session(req).catch((e: unknown) => {
          lastCode = e instanceof ServerError ? e.code : 'offline'
          throw e
        })
    },
    examples: {
      match: (hands) => known.match(hands),
      alike: (hands) => known.alike(hands),
      learn: (words, hands) => known.learn(words, hands)
    },
    captureTarget: () => {
      const top = front(live.desktop)
      return top && { id: 0n, title: top.title }
    },
    async prepare(action) {
      const before = live.desktop
      const top = front(before)?.title ?? null
      const { title, question } = describeAction(action, top)
      // Something that cannot work is said before the question, as in the app.
      const trial = run(before, action)
      if (!trial.ok) return { ok: false, message: trial.message }
      return {
        ok: true,
        title,
        question,
        targetWindow: top,
        async run(signal) {
          if (signal.aborted) return { ok: false, message: 'Stopped. Nothing ran.' }
          const { ok, message, desktop } = run(live.desktop, action)
          const back = live.desktop
          change({ desktop })
          if (!ok || !desktop.before) return { ok, message }
          return {
            ok,
            message,
            undo: {
              title,
              needsYes: false,
              warnings: [],
              run: async () => {
                change({ desktop: { ...back, before: null } })
                return { ok: true, message: 'The last action is undone.' }
              }
            }
          }
        }
      }
    },
    media: (c) => send?.(c),
    onState(next) {
      const failed = next.phase === 'failed' && live.app.phase !== 'failed'
      const problem = failed ? ((lastCode && IN_A_PAGE[lastCode]) ?? next.message) : next.listening ? null : live.problem
      if (failed && lastCode === 'bad_code') code.set(null)
      change({ app: next, problem, unlocked: live.unlocked && code.get() !== null })
    },
    onEvent: () => undefined
  })
  const stopMedia = startMedia(bridge, browserEnv())

  /** Ends the call on Sign-Speak's side and on ours. */
  const hangUp = (why: string | null) => {
    if (!live.app.listening) return
    leaving = true
    app.stopListening()
    setTimeout(() => (leaving = false))
    change({ problem: why })
  }
  let hidden: ReturnType<typeof setTimeout> | undefined
  const onHide = () => {
    clearTimeout(hidden)
    if (document.hidden) hidden = setTimeout(() => hangUp('The call ended because this tab was out of sight.'), HIDDEN_LIMIT_MS)
  }
  const onLeave = () => hangUp(null)
  document.addEventListener('visibilitychange', onHide)
  addEventListener('pagehide', onLeave)

  const begin = async () => {
    lastCode = null
    change({ problem: null })
    void starters()
    void loadHands().catch(() => undefined)
    await app.startListening()
  }
  return {
    get: () => live,
    /** Asks the server about the code. Returns what is wrong, or null. */
    async unlock(typed: string): Promise<string | null> {
      const next = typed.trim()
      if (!next) return 'Enter the code first.'
      try {
        await server.status(next)
      } catch (e) {
        return says(e)
      }
      code.set(next)
      app.accessChanged()
      change({ unlocked: true, problem: null })
      return null
    },
    /** A code from earlier in this tab. */
    async again(): Promise<void> {
      const old = code.get()
      if (old && (await this.unlock(old)) !== null) code.set(null)
    },
    forget(): void {
      hangUp(null)
      code.set(null)
      app.accessChanged()
      change({ unlocked: false, problem: null })
    },
    async camera(): Promise<void> {
      if (live.app.listening) app.stopListening()
      await begin()
    },
    async clip(id: string): Promise<void> {
      const swap = live.app.listening && live.app.source === 'clip'
      app.useClip({ url: `/media/${id}.mp4`, synthetic: true })
      if (!swap) await begin()
    },
    stop: () => hangUp(null),
    yes: () => void app.confirm(live.app.action?.id),
    no: () => app.cancel(),
    hold: () => app.holdAutoRun(),
    undo: () => void app.undo(),
    type: (text: string) => void app.submitText(text),
    /** One of the sentences that move like what was signed. */
    meant: (text: string) => void app.editTranscript(text),
    startSentence: () => app.startSentence(),
    endSentence: () => app.endSentence(),
    closeWindow: (title: string) => change({ desktop: { ...live.desktop, windows: live.desktop.windows.filter((w) => w.title !== title), before: null } }),
    end(): void {
      hangUp(null)
      stopMedia()
      clearTimeout(hidden)
      document.removeEventListener('visibilitychange', onHide)
      removeEventListener('pagehide', onLeave)
    }
  }
}
export type Engine = ReturnType<typeof createLive>
