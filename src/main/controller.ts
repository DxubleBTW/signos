import { randomUUID } from 'node:crypto'
import { describeAction } from '@engine/describe'
import { interpret } from '@engine/interpret'
import { assess } from '@engine/safety'
import type { Action, InterpretedBy } from '@shared/actions'
import type { Result } from '@shared/api'
import type { MediaCommand, MediaEvent, Segment } from '@shared/media'
import type { SessionRequest, SessionResponse } from '@shared/protocol'
import type { Settings } from '@shared/settings'
import { initialState, type ActionView, type AppState, type HistoryEntry } from '@shared/state'
import { ServerError } from './serverError'

const QUIET_LIMIT_MS = 180_000
const DONE_FOR_MS = 3_000
const HISTORY_LIMIT = 100

export interface TargetWindow {
  id: bigint
  title: string
}

export interface Undo {
  title: string
  needsYes: boolean
  warnings: string[]
  run(): Promise<Result>
}

export type RunResult = Result & { undo?: Undo }

/** An action tied to one real app, window or file. What the user sees is what runs. */
export type Prepared =
  | { ok: true; title: string; question: string; targetWindow: string | null; run(): Promise<RunResult> }
  | { ok: false; message: string }

export interface ControllerDeps {
  settings(): Settings
  hasAccess(): boolean
  server: {
    session(req: SessionRequest): Promise<SessionResponse>
    registerCall(callId: string): Promise<void>
    interpret(text: string): Promise<Action | null>
    feedback(body: { segmentId: string; rating: 'good' | 'bad'; correction?: string }): Promise<void>
    translate(data: ArrayBuffer, mimeType: string): Promise<{ text: string; segments: Segment[] }>
  }
  /** The window the user was working in, never one of ours. */
  captureTarget(): TargetWindow | null
  prepare(action: Action, target: TargetWindow | null): Promise<Prepared>
  media(command: MediaCommand): void
  onState(state: AppState): void
  /** For delay measurements. Never carries the words. */
  onEvent(name: 'connect' | 'call_opened' | 'admitted' | 'signing_started' | 'partial' | 'signing_stopped' | 'final' | 'action_shown' | 'avatar_started' | 'error'): void
}

/** Live problems that recording can get around. */
const USE_RECORDING = new Set(['waiting_timeout', 'overloaded', 'too_many_waiting', 'not_available', 'worker_error', 'internal_error', 'connect_failed'])

const PROBLEMS: Record<string, { message: string; fix: AppState['fix'] }> = {
  camera_denied: { message: 'Windows did not let SignOS use the camera. Allow camera access, then try again.', fix: 'camera_permission' },
  camera_missing: { message: 'No camera was found. Plug one in, or pick another camera in settings.', fix: 'open_settings' },
  camera_busy: { message: 'Another app is using the camera. Close it, then try again.', fix: 'retry' },
  clip_failed: { message: 'That video file could not be played. Pick another one.', fix: 'open_settings' },
  connection_lost: { message: 'The connection was lost. Check your internet, then start listening again.', fix: 'retry' },
  quota_exceeded: { message: 'The Sign-Speak credit for this demo is used up.', fix: null },
  insufficient_credits: { message: 'The Sign-Speak credit for this demo is used up.', fix: null },
  session_expired: { message: 'This listening session reached its time limit. Start listening again.', fix: 'retry' }
}
const OTHER_PROBLEM = { message: 'Reading your signing stopped working. Start listening again.', fix: 'retry' as const }

export function createController(deps: ControllerDeps) {
  let state: AppState = { ...initialState, mode: deps.hasAccess() ? 'live' : 'practice' }
  let target: TargetWindow | null = null
  let segments: Segment[] = []
  let clip: { url: string; synthetic: boolean } | null = null
  let shown: Extract<Prepared, { ok: true }> | null = null
  let lastUndo: { undo: Undo; historyId: string } | null = null
  /** Goes up with every listening session. A late answer from an old one is ignored. */
  let sessionNo = 0
  /** Goes up with every new sentence, answer or edit. A late answer for old words is ignored. */
  let turn = 0
  /** Sentences that are still being read, and how many of those the user already answered in another way. */
  let reading = 0
  let dropped = 0
  let autoRun: NodeJS.Timeout | undefined
  let quiet: NodeJS.Timeout | undefined
  let sessionEnd: NodeJS.Timeout | undefined
  let backToReady: NodeJS.Timeout | undefined

  function set(patch: Partial<AppState>): void {
    state = { ...state, ...patch }
    deps.onState(state)
  }

  const questionOpen = () => state.phase === 'review' || state.phase === 'confirm'
  const restPhase = () => (state.listening ? 'ready' : 'idle')

  function clearTimers(): void {
    clearTimeout(autoRun)
    clearTimeout(backToReady)
  }

  function touch(): void {
    clearTimeout(quiet)
    if (!state.listening) return
    quiet = setTimeout(() => {
      endSession()
      set({ phase: 'idle', action: null, autoRunAt: null, message: 'Listening stopped after 3 minutes without signing.', fix: null })
    }, QUIET_LIMIT_MS)
  }

  function addHistory(entry: Omit<HistoryEntry, 'id' | 'at'>): string {
    const id = randomUUID()
    const older = state.history.map((h) => ({ ...h, canUndo: entry.canUndo ? false : h.canUndo }))
    set({ history: [{ id, at: Date.now(), ...entry }, ...older].slice(0, HISTORY_LIMIT) })
    return id
  }

  /** Closes the call without touching what is on screen. */
  function endSession(): void {
    sessionNo++
    turn++
    reading = dropped = 0
    clearTimers()
    clearTimeout(quiet)
    clearTimeout(sessionEnd)
    shown = null
    if (state.listening) deps.media({ type: 'disconnect' })
    set({ listening: false, avatarSigning: false, queuePosition: null })
  }

  function fail(message: string, fix: AppState['fix']): void {
    endSession()
    set({ phase: 'failed', message, fix, action: null, autoRunAt: null })
  }

  async function startListening(): Promise<void> {
    if (state.listening) return
    if (!deps.hasAccess()) {
      set({ phase: 'failed', mode: 'practice', message: 'Add your access code in settings to start signing. You can still type commands.', fix: 'open_settings' })
      return
    }
    clearTimers()
    turn++
    shown = null
    const mine = ++sessionNo
    set({ phase: 'connecting', listening: true, mode: 'live', message: null, fix: null, action: null, autoRunAt: null, transcript: null })
    deps.onEvent('connect')
    const { handsFree, avatarOn, avatarId, cameraId } = deps.settings()
    try {
      const s = await deps.server.session({ handsFree, avatar: avatarOn ? avatarId : null })
      if (mine !== sessionNo) return
      deps.media({ type: 'connect', clientSecret: s.clientSecret, iceServers: s.iceServers, cameraId, clipUrl: clip?.url ?? null, handsFree })
      sessionEnd = setTimeout(() => fail(PROBLEMS.session_expired!.message, 'retry'), s.maxSeconds * 1000)
      touch()
    } catch (e) {
      if (mine !== sessionNo) return
      const code = e instanceof ServerError ? e.code : 'offline'
      fail(e instanceof ServerError ? e.message : 'SignOS could not reach its server.', code === 'bad_code' ? 'open_settings' : code === 'daily_limit' || code === 'budget_reached' ? null : 'retry')
    }
  }

  function stopListening(): void {
    endSession()
    set({ phase: 'idle', action: null, autoRunAt: null, message: null, fix: null })
  }

  function startRecordingMode(): void {
    clearTimeout(sessionEnd)
    deps.media({ type: 'disconnect' })
    deps.media({ type: 'open_recorder', cameraId: deps.settings().cameraId, clipUrl: clip?.url ?? null })
    set({
      mode: 'upload',
      phase: 'ready',
      queuePosition: null,
      message: 'Live reading is not available right now. SignOS will record each sentence, then read it. This is slower.'
    })
    touch()
  }

  function holdAutoRun(): void {
    clearTimeout(autoRun)
    if (state.autoRunAt !== null) set({ autoRunAt: null })
  }

  function signingStarted(): void {
    touch()
    reading++
    clearTimeout(backToReady)
    deps.onEvent('signing_started')
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    if (questionOpen()) {
      holdAutoRun()
      set({ message: 'Reading your answer.' })
      return
    }
    turn++
    target = deps.captureTarget()
    segments = []
    set({ phase: 'signing', transcript: { text: '', final: false, edited: false, canSendFeedback: false }, action: null, message: null, fix: null })
  }

  function signingStopped(): void {
    touch()
    deps.onEvent('signing_stopped')
    if (state.phase === 'signing') set({ phase: 'finishing' })
  }

  async function show(view: ActionView, prepared: Extract<Prepared, { ok: true }>): Promise<void> {
    clearTimers()
    shown = prepared
    const { autoRunSeconds, avatarOn } = deps.settings()
    const auto = !view.needsYes && autoRunSeconds > 0
    set({
      phase: view.needsYes ? 'confirm' : 'review',
      action: view,
      autoRunAt: auto ? Date.now() + autoRunSeconds * 1000 : null,
      targetWindow: prepared.targetWindow,
      message: null,
      fix: null
    })
    deps.onEvent('action_shown')
    if (auto) autoRun = setTimeout(() => void confirm(), autoRunSeconds * 1000)
    if (avatarOn && state.listening && state.mode === 'live') deps.media({ type: 'sign', text: view.question })
  }

  function unclear(message: string): void {
    shown = null
    set({ phase: 'unclear', action: null, autoRunAt: null, message, fix: null })
  }

  async function offer(action: Action, by: InterpretedBy, mine: number): Promise<void> {
    if (action.type === 'undo') return offerUndo(by)
    let prepared: Prepared
    try {
      prepared = await deps.prepare(action, target)
    } catch {
      prepared = { ok: false, message: 'Something went wrong while getting that ready. Try again.' }
    }
    if (mine !== turn) return
    if (!prepared.ok) return unclear(prepared.message)
    const { needsYes, warnings } = assess(action, { by, targetWindow: prepared.targetWindow })
    await show({ action, title: prepared.title, question: prepared.question, warnings, needsYes, by }, prepared)
  }

  async function offerUndo(by: InterpretedBy): Promise<void> {
    if (!lastUndo) return unclear('There is nothing to undo.')
    const { undo } = lastUndo
    const plainTitle = describeAction({ type: 'undo' }, null).title
    const title = undo.needsYes ? undo.title : `${plainTitle}: ${undo.title}`
    const safety = assess({ type: 'undo' }, { by, targetWindow: null })
    await show(
      { action: { type: 'undo' }, title, question: `${title}?`, warnings: [...undo.warnings, ...safety.warnings], needsYes: undo.needsYes || safety.needsYes, by },
      { ok: true, title, question: `${title}?`, targetWindow: null, run: runUndo }
    )
  }

  async function runUndo(): Promise<Result> {
    if (!lastUndo) return { ok: false, message: 'There is nothing to undo.' }
    const { undo, historyId } = lastUndo
    lastUndo = null
    const result = await undo.run().catch(() => ({ ok: false, message: 'That could not be undone.' }))
    set({
      canUndo: false,
      history: state.history.map((h) => (h.id === historyId ? { ...h, canUndo: false, outcome: result.ok ? 'undone' : h.outcome } : h))
    })
    return result
  }

  async function understand(text: string, options: { fresh: boolean }): Promise<void> {
    const asking = questionOpen() && !options.fresh
    const mine = ++turn
    if (!asking) {
      clearTimers()
      shown = null
      set({ phase: 'thinking', action: null, autoRunAt: null, message: null, fix: null })
    }
    const { shortcuts, useClaude } = deps.settings()
    const meaning = await interpret(text, {
      shortcuts,
      questionOpen: asking,
      askClaude: useClaude && deps.hasAccess() && !asking ? (s) => deps.server.interpret(s) : null
    })
    if (mine !== turn) return

    if (meaning.kind === 'answer') return meaning.yes ? confirm() : cancel()
    if (meaning.kind === 'action') {
      if (asking) {
        const old = state.action
        if (old) addHistory({ sentence: state.transcript?.text ?? '', title: old.title, outcome: 'cancelled', canUndo: false })
        set({ transcript: { text, final: true, edited: false, canSendFeedback: canCorrect() } })
      }
      return offer(meaning.action, meaning.by, mine)
    }
    if (asking) return set({ message: `SignOS read "${text}". Sign yes or no, or use the buttons.` })
    unclear(
      meaning.reason === 'helper_unavailable'
        ? 'SignOS does not know this sentence. Try simpler words, such as "open Chrome".'
        : 'This does not look like something SignOS can do, so nothing ran.'
    )
  }

  /** Corrections are per segment, so only a one-segment sentence can be corrected as a whole. */
  const canCorrect = () => deps.settings().sendFeedback && segments.length === 1

  async function finalWords(raw: string, segs: Segment[]): Promise<void> {
    touch()
    deps.onEvent('final')
    reading = Math.max(0, reading - 1)
    if (dropped > 0) {
      dropped--
      return
    }
    const text = raw.replace(/\s+/g, ' ').trim()
    if (!text) {
      if (questionOpen()) set({ message: 'No words came through. Sign yes or no, or use the buttons.' })
      else set({ phase: 'ready', transcript: null, message: 'No words came through. Check that your hands and face are in view, then sign again.' })
      return
    }
    segments = segs
    if (!questionOpen()) set({ transcript: { text, final: true, edited: false, canSendFeedback: canCorrect() } })
    await understand(text, { fresh: false })
  }

  async function confirm(): Promise<void> {
    const prepared = shown
    const view = state.action
    if (!prepared || !view || !questionOpen()) return
    clearTimers()
    dropped = reading
    shown = null
    const mine = ++turn
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    set({ phase: 'running', autoRunAt: null, message: null })
    const result: RunResult = await prepared.run().catch(() => ({ ok: false, message: 'That did not work. Nothing else was changed.' }))
    const isUndo = view.action.type === 'undo'
    if (!isUndo) {
      const id = addHistory({
        sentence: state.transcript?.text ?? '',
        title: view.title,
        outcome: result.ok ? 'done' : 'failed',
        message: result.message,
        canUndo: result.undo !== undefined
      })
      lastUndo = result.undo ? { undo: result.undo, historyId: id } : null
      set({ canUndo: lastUndo !== null, history: state.history.map((h) => (h.id === id ? h : { ...h, canUndo: false })) })
    }
    if (mine !== turn) return
    set({ phase: result.ok ? 'done' : 'failed', message: result.message, fix: null })
    if (result.ok) backToReady = setTimeout(() => mine === turn && set({ phase: restPhase(), action: null }), DONE_FOR_MS)
  }

  function cancel(): void {
    if (!questionOpen()) {
      if (state.phase === 'unclear' || state.phase === 'failed' || state.phase === 'thinking') {
        turn++
        set({ phase: restPhase(), action: null, transcript: null, message: null, fix: null })
      }
      return
    }
    clearTimers()
    dropped = reading
    turn++
    shown = null
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    if (state.action) addHistory({ sentence: state.transcript?.text ?? '', title: state.action.title, outcome: 'cancelled', canUndo: false })
    set({ phase: restPhase(), action: null, autoRunAt: null, message: 'Dropped. Nothing ran.' })
  }

  async function typed(text: string, edited: boolean): Promise<void> {
    const clean = text.replace(/\s+$/, '').slice(0, 1000)
    if (!clean.trim()) return
    if (!edited) {
      target = deps.captureTarget()
      segments = []
    }
    touch()
    set({ transcript: { text: clean, final: true, edited, canSendFeedback: edited && canCorrect() } })
    await understand(clean, { fresh: true })
  }

  function onMedia(e: MediaEvent): void {
    if (e.type === 'source') return
    if (!state.listening) return
    switch (e.type) {
      case 'call_opened':
        deps.onEvent('call_opened')
        void deps.server.registerCall(e.callId).catch(() => undefined)
        break
      case 'waiting':
        set({ phase: 'waiting', queuePosition: e.position })
        break
      case 'admitted':
        deps.onEvent('admitted')
        touch()
        set({ phase: 'ready', queuePosition: null })
        break
      case 'signing_started':
        signingStarted()
        break
      case 'signing_stopped':
        signingStopped()
        break
      case 'partial':
        deps.onEvent('partial')
        touch()
        if (state.phase === 'signing' || state.phase === 'finishing')
          set({ transcript: { text: e.text, final: false, edited: false, canSendFeedback: false } })
        break
      case 'final':
        void finalWords(e.text, e.segments)
        break
      case 'avatar':
        if (e.signing) deps.onEvent('avatar_started')
        set({ avatarSigning: e.signing })
        break
      case 'recorded': {
        const mine = turn
        deps.server.translate(e.data, e.mimeType).then(
          (r) => {
            if (mine === turn) void finalWords(r.text, r.segments)
          },
          (err: unknown) => {
            if (mine === turn) set({ phase: 'failed', message: err instanceof ServerError ? err.message : 'That recording could not be read. Sign it again.', fix: null })
          }
        )
        break
      }
      case 'error': {
        deps.onEvent('error')
        if (!e.fatal) break
        if (state.mode === 'live' && USE_RECORDING.has(e.code)) return startRecordingMode()
        const p = PROBLEMS[e.code] ?? OTHER_PROBLEM
        fail(p.message, p.fix)
        break
      }
      case 'ended':
        if (state.mode === 'live') fail(PROBLEMS.connection_lost!.message, 'retry')
        break
      case 'usage':
        break
    }
  }

  return {
    getState: () => state,
    startListening,
    stopListening,
    startSentence(): void {
      if (!state.listening || state.phase === 'connecting' || state.phase === 'waiting') return
      deps.media({ type: 'start_sentence' })
      if (state.mode === 'upload') signingStarted()
    },
    endSentence(): void {
      deps.media({ type: 'end_sentence' })
      if (state.mode === 'upload') signingStopped()
    },
    confirm,
    cancel,
    holdAutoRun,
    editTranscript: (text: string) => typed(text, true),
    submitText: (text: string) => typed(text, false),
    async undo(): Promise<Result> {
      if (!lastUndo) return { ok: false, message: 'There is nothing to undo.' }
      if (lastUndo.undo.needsYes) {
        turn++
        await offerUndo('rules')
        return { ok: true, message: 'Check the question first.' }
      }
      const r = await runUndo()
      set({ message: r.message })
      return r
    },
    clearHistory(): void {
      set({ history: [] })
    },
    async sendFeedback(correction: string): Promise<Result> {
      const text = correction.replace(/\s+/g, ' ').trim()
      const segment = segments[0]
      if (!deps.settings().sendFeedback) return { ok: false, message: 'Sending corrections is turned off in settings.' }
      if (!segment || segments.length !== 1 || !text) return { ok: false, message: 'This sentence cannot be corrected.' }
      try {
        await deps.server.feedback({ segmentId: segment.id, rating: 'bad', correction: text })
      } catch (e) {
        return { ok: false, message: e instanceof ServerError ? e.message : 'The correction could not be sent.' }
      }
      segments = []
      if (state.transcript) set({ transcript: { ...state.transcript, canSendFeedback: false } })
      return { ok: true, message: 'Correction sent to Sign-Speak. Thank you.' }
    },
    useClip(next: { url: string; synthetic: boolean }): void {
      const swap = state.listening && clip !== null
      if (state.listening && !swap) stopListening()
      clip = next
      if (swap) {
        touch()
        deps.media({ type: 'play_clip', clipUrl: next.url })
      }
      set({ source: 'clip', synthetic: next.synthetic })
    },
    useCamera(): void {
      if (state.listening) stopListening()
      clip = null
      set({ source: 'camera', synthetic: false })
    },
    accessChanged(): void {
      if (!state.listening) set({ mode: deps.hasAccess() ? 'live' : 'practice', ...(state.phase === 'failed' && { phase: 'idle' as const, message: null, fix: null }) })
    },
    onMedia
  }
}

export type Controller = ReturnType<typeof createController>
