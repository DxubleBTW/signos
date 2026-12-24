/**
 * A fake `window.signos` for the gallery. It acts out the state machine with timers so the
 * screens can be clicked through without the main process. Not part of the production build.
 */
import type { Action } from '@shared/actions'
import type { AccessStatus, PanelPage, Result, SignosApi } from '@shared/api'
import { defaultSettings, type Settings } from '@shared/settings'
import type { Signs } from '@shared/api'
import { initialState, type ActionView, type AppState, type HistoryEntry } from '@shared/state'

export interface MockOptions {
  state?: Partial<AppState>
  settings?: Partial<Settings>
  access?: AccessStatus
  taught?: Signs['taught']
  /** Keep the shown screen: the countdown starts again instead of running. */
  frozen?: boolean
  onOpenPanel?: (page: PanelPage) => void
}

export const MOCK_APPS = [
  'Calculator',
  'Camera',
  'Google Chrome',
  'Microsoft Edge',
  'Microsoft Teams',
  'Microsoft Word',
  'Notepad',
  'Outlook',
  'Paint',
  'Spotify',
  'Visual Studio Code',
  'Zoom'
]

export const MOCK_CLIPS = [
  { id: 'open-notepad', title: 'Open Notepad' },
  { id: 'search-weather', title: 'Search for the weather' },
  { id: 'volume-down', title: 'Turn the volume down' }
]

const CLIP_WORDS: Record<string, string> = {
  'open-notepad': 'open notepad',
  'search-weather': 'search for weather in boston',
  'volume-down': 'volume down'
}

let views = 0
function view(action: Action, title: string, question: string, warnings: string[] = [], by: ActionView['by'] = 'rules'): ActionView {
  return { id: ++views, action, title, question, warnings, details: [], needsYes: warnings.length > 0 || by === 'claude', by }
}

/** A tiny stand-in for the engine, enough to click through the gallery. */
export function mockInterpret(text: string, targetWindow: string | null): ActionView | { unclear: string | null } {
  const s = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').trim()
  let m: RegExpExecArray | null
  if ((m = /^open (.+)$/.exec(s))) {
    const name = m[1]!
    const app = MOCK_APPS.find((a) => a.toLowerCase().includes(name))
    if (!app) return { unclear: `I could not find an app called ${name.replace(/^\w/, (c) => c.toUpperCase())}.` }
    return view({ type: 'open_app', app }, `Open ${app}`, `Open ${app}?`)
  }
  if ((m = /^close (.+)$/.exec(s))) {
    const target = m[1]!.replace(/^\w/, (c) => c.toUpperCase())
    return view({ type: 'close_window', target }, `Close ${target}`, `Close ${target}?`, ['Unsaved work may be lost.'])
  }
  if ((m = /^type (.+)$/.exec(s))) {
    const typed = text.trim().slice(5)
    const warnings = targetWindow ? [] : ['SignOS cannot tell which window this goes to.']
    return view({ type: 'type_text', text: typed }, `Type "${typed}"`, `Type "${typed}"?`, warnings)
  }
  if ((m = /^search (?:for )?(.+)$/.exec(s))) {
    return view({ type: 'web_search', query: m[1]! }, `Search the web for "${m[1]}"`, `Search for "${m[1]}"?`)
  }
  if (/^(volume|turn the volume) down$/.test(s)) return view({ type: 'volume', change: 'down' }, 'Turn the volume down', 'Turn the volume down?')
  if (/^(volume|turn the volume) up$/.test(s)) return view({ type: 'volume', change: 'up' }, 'Turn the volume up', 'Turn the volume up?')
  if (/^(press )?enter$/.test(s)) return view({ type: 'press_key', key: 'enter' }, 'Press Enter', 'Press Enter?', ['It may send a message or submit a form.'])
  if (/^(play|put on) (some )?music$/.test(s)) {
    return view({ type: 'open_app', app: 'Spotify' }, 'Open Spotify', 'Open Spotify?', [], 'claude')
  }
  return { unclear: null }
}

export function createMock(opts: MockOptions = {}): SignosApi {
  let state: AppState = { ...initialState, ...opts.state }
  let settings: Settings = { ...defaultSettings, ...opts.settings }
  let access: AccessStatus = opts.access ?? { hasCode: true, sessionsLeftToday: 12 }
  const stateListeners = new Set<(s: AppState) => void>()
  const settingsListeners = new Set<(s: Settings) => void>()
  let timers: number[] = []
  let lastSentence = ''
  let taught = opts.taught ?? []

  const emit = () => {
    const snapshot = structuredClone(state)
    for (const cb of stateListeners) cb(snapshot)
  }
  const set = (patch: Partial<AppState>) => {
    state = { ...state, ...patch }
    emit()
  }
  const later = (ms: number, fn: () => void) => {
    timers.push(window.setTimeout(fn, ms))
  }
  const clearTimers = () => {
    timers.forEach((t) => window.clearTimeout(t))
    timers = []
  }
  const afterAction = (): 'ready' | 'idle' => (state.listening ? 'ready' : 'idle')

  const addHistory = (entry: Omit<HistoryEntry, 'id' | 'at'>) => {
    const history = state.history.map((h) => ({ ...h, canUndo: false }))
    set({ history: [{ ...entry, id: `h-${Date.now()}`, at: Date.now() }, ...history] })
  }

  // Countdown: runs the action at autoRunAt, or starts it again when frozen.
  window.setInterval(() => {
    if (state.phase !== 'review' || state.autoRunAt === null || Date.now() < state.autoRunAt) return
    if (opts.frozen) set({ autoRunAt: Date.now() + settings.autoRunSeconds * 1000 })
    else if (state.action) void api.confirm(state.action.id)
  }, 200)

  const work = (sentence: string, edited: boolean) => {
    clearTimers()
    lastSentence = sentence
    set({
      phase: 'thinking',
      transcript: { text: sentence, final: true, edited, canSendFeedback: edited && state.listening },
      action: null,
      message: null,
      autoRunAt: null,
      fix: null
    })
    later(700, () => {
      const result = mockInterpret(sentence, state.targetWindow)
      if ('unclear' in result) {
        set({ phase: 'unclear', message: result.unclear })
        return
      }
      if (result.needsYes) set({ phase: 'confirm', action: result, autoRunAt: null })
      else
        set({
          phase: 'review',
          action: result,
          autoRunAt: settings.autoRunSeconds > 0 ? Date.now() + settings.autoRunSeconds * 1000 : null
        })
    })
  }

  const sign = (words: string) => {
    clearTimers()
    const parts = words.split(' ')
    set({ phase: 'signing', transcript: { text: '', final: false, edited: false, canSendFeedback: false }, action: null, message: null })
    parts.forEach((_, i) => {
      later(500 * (i + 1), () =>
        set({ transcript: { text: parts.slice(0, i + 1).join(' '), final: false, edited: false, canSendFeedback: false } })
      )
    })
    if (!settings.handsFree) return
    later(500 * parts.length + 700, () => {
      set({ phase: 'finishing' })
      later(500, () => {
        set({ synthetic: false, transcript: { text: words, final: true, edited: false, canSendFeedback: true } })
        work(words, false)
      })
    })
  }

  const ok = (message: string): Result => ({ ok: true, message })

  const api: SignosApi = {
    async getState() {
      return structuredClone(state)
    },
    onState(cb) {
      stateListeners.add(cb)
      return () => stateListeners.delete(cb)
    },
    async startListening() {
      clearTimers()
      set({ phase: 'connecting', listening: true, message: null, fix: null, transcript: null, action: null })
      later(900, () => set({ phase: 'waiting', queuePosition: 2 }))
      later(1800, () => set({ queuePosition: 1 }))
      later(2700, () => set({ phase: 'ready', queuePosition: null, targetWindow: 'Untitled - Notepad' }))
    },
    async stopListening() {
      clearTimers()
      set({ phase: 'idle', listening: false, transcript: null, action: null, autoRunAt: null, synthetic: false, source: 'camera', avatarSigning: false })
    },
    async startSentence() {
      sign('open notepad')
    },
    async endSentence() {
      clearTimers()
      const text = state.transcript?.text || 'open notepad'
      set({ phase: 'finishing' })
      later(500, () => work(text, false))
    },
    async confirm(offerId) {
      const a = state.action
      if (!a || a.id !== offerId) return
      clearTimers()
      set({ phase: 'running', autoRunAt: null, message: null })
      later(700, () => {
        const message = a.action.type === 'type_text' ? `Typed the text into ${state.targetWindow ?? 'the window'}.` : `${a.title}: done.`
        set({ phase: 'done', message, canUndo: true })
        addHistory({ sentence: lastSentence, title: a.title, outcome: 'done', canUndo: true })
        later(3000, () => set({ phase: afterAction(), transcript: null, action: null }))
      })
    },
    async cancel() {
      clearTimers()
      if (state.action) addHistory({ sentence: lastSentence, title: state.action.title, outcome: 'cancelled', canUndo: false })
      set({ phase: afterAction(), action: null, transcript: null, autoRunAt: null, message: 'Cancelled. Nothing ran.' })
    },
    async holdAutoRun() {
      if (state.autoRunAt !== null) set({ autoRunAt: null })
    },
    async editTranscript(text) {
      work(text, true)
    },
    async submitText(text) {
      work(text, false)
    },
    async undo() {
      if (!state.canUndo) return { ok: false, message: 'There is nothing to undo.' }
      const last = state.history.find((h) => h.canUndo)
      set({
        canUndo: false,
        history: state.history.map((h) => (h === last ? { ...h, outcome: 'undone', canUndo: false } : h))
      })
      return ok(last ? `Undid: ${last.title}.` : 'Undone.')
    },
    async clearHistory() {
      set({ history: [] })
    },
    async sendFeedback() {
      if (!settings.sendFeedback) return { ok: false, message: 'Sending corrections is off. Turn it on in settings.' }
      if (state.transcript) set({ transcript: { ...state.transcript, canSendFeedback: false } })
      return ok('Sent. Thank you for the correction.')
    },
    async getSettings() {
      return structuredClone(settings)
    },
    async updateSettings(patch) {
      settings = { ...settings, ...patch }
      const snapshot = structuredClone(settings)
      for (const cb of settingsListeners) cb(snapshot)
      return ok('Saved.')
    },
    onSettings(cb) {
      settingsListeners.add(cb)
      return () => settingsListeners.delete(cb)
    },
    async getAccess() {
      return { ...access }
    },
    async setAccessCode(code) {
      await new Promise((r) => setTimeout(r, 400))
      if (code.toLowerCase() === 'bad') return { ok: false, message: 'That code did not work. Check it and try again.' }
      access = { hasCode: true, sessionsLeftToday: 20 }
      set({ mode: 'live' })
      return ok('The code works. It is saved on this computer.')
    },
    async pauseHotkey() {},
    async listApps() {
      return [...MOCK_APPS]
    },
    async chooseTestClip() {
      set({ source: 'clip', synthetic: false })
      return ok('Playing signing-test.mp4 in place of the camera.')
    },
    async listSampleClips() {
      return [...MOCK_CLIPS]
    },
    async playSampleClip(id) {
      const words = CLIP_WORDS[id]
      if (!words) return { ok: false, message: 'That clip is missing.' }
      set({ source: 'clip', synthetic: true, listening: true })
      sign(words)
      return ok('Playing the sample clip. Look at the bar at the bottom of your screen.')
    },
    async useCamera() {
      set({ source: 'camera', synthetic: false })
    },
    async listSigns() {
      return { commands: MOCK_CLIPS.map((c) => ({ sentence: c.title, clip: c.id })), taught: structuredClone(taught) }
    },
    async teachSign(sentence) {
      const old = taught.find((x) => x.sentence === sentence)
      taught = [...taught.filter((x) => x !== old), { sentence, times: Math.min(3, (old?.times ?? 0) + 1) }]
      return ok('Saved on this PC.')
    },
    async matchSign() {
      return taught.at(-1)?.sentence ?? null
    },
    async forgetSigns(sentence) {
      taught = sentence === null ? [] : taught.filter((x) => x.sentence !== sentence)
    },
    async openCameraSettings() {
      console.info('[mock] openCameraSettings')
    },
    async openPanel(page) {
      opts.onOpenPanel?.(page)
      console.info('[mock] openPanel', page)
    },
    async setCardHeight() {},
    async closePanel() {
      console.info('[mock] closePanel')
    },
    async hideOverlay() {
      console.info('[mock] hideOverlay')
    }
  }
  return api
}
