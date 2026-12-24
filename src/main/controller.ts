import { randomUUID } from 'node:crypto'
import { readAnswer } from '@engine/answers'
import { describeAction, detailsOf } from '@engine/describe'
import { interpret, saysNot } from '@engine/interpret'
import { assess } from '@engine/safety'
import { plain } from '@engine/text'
import type { Action, InterpretedBy } from '@shared/actions'
import type { Result } from '@shared/api'
import type { HandPoints, MediaCommand, MediaEvent, Segment } from '@shared/media'
import type { SessionRequest, SessionResponse } from '@shared/protocol'
import type { Settings } from '@shared/settings'
import { initialState, type ActionView, type AppState, type HistoryEntry } from '@shared/state'
import { createSentences, type Sentence } from './sentences'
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
  run(signal: AbortSignal): Promise<Result>
}

export type RunResult = Result & { undo?: Undo }

/** An action tied to one real app, window or file. What the user sees is what runs. */
export type Prepared =
  | {
      ok: true
      title: string
      question: string
      targetWindow: string | null
      /** Program name of the target window, for the safety check. */
      program?: string | null
      /** Has no effect after `signal` is stopped. */
      run(signal: AbortSignal): Promise<RunResult>
    }
  | { ok: false; message: string }

export interface ControllerDeps {
  settings(): Settings
  hasAccess(): boolean
  server: {
    session(req: SessionRequest): Promise<SessionResponse>
    registerCall(callId: string): Promise<void>
    /** Hangs up and gives back the credit that was held for the call. */
    endCall(callId: string): Promise<void>
    interpret(text: string): Promise<Action | null>
    feedback(body: { segmentId: string; rating: 'good' | 'bad'; correction?: string }): Promise<void>
    translate(data: ArrayBuffer, mimeType: string): Promise<{ text: string; segments: Segment[] }>
  }
  /** Compares and keeps how the hands moved, on this PC. */
  examples: {
    match(hands: HandPoints[]): string | null
    alike(hands: HandPoints[]): string[]
    learn(sentence: string, hands: HandPoints[]): boolean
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
  quota_exceeded: { message: 'The Sign-Speak credit for this demo is used up. You can still type commands.', fix: null },
  insufficient_credits: { message: 'The Sign-Speak credit for this demo is used up. You can still type commands.', fix: null },
  session_expired: { message: 'This listening session reached its time limit. Start listening again.', fix: 'retry' }
}
const TELL_AGAIN_MS = 2000
const NOT_RECORDED = 'That sentence could not be recorded. Sign it again.'
const OTHER_PROBLEM = { message: 'Reading your signing stopped working. Start listening again.', fix: 'retry' as const }

export function createController(deps: ControllerDeps) {
  let state: AppState = { ...initialState, mode: deps.hasAccess() ? 'live' : 'practice' }
  let target: TargetWindow | null = null
  let segments: Segment[] = []
  /** How the hands moved in the sentence on screen. */
  let hands: HandPoints[] | null = null
  let synthetic = false
  let clip: { url: string; synthetic: boolean } | null = null
  let shown: Extract<Prepared, { ok: true }> | null = null
  let offers = 0
  let lastUndo: { undo: Undo; historyId: string } | null = null
  /** Counts the actions that ran, in the order of their Yes. One that ends after a newer one must not speak for it. */
  let started = 0
  let ended = 0
  /** Stops for actions that were confirmed and have not ended. */
  const running = new Set<AbortController>()
  /** The live call that the server knows about. `known` is null once it was told. */
  let call: { id: string; known: Promise<void> | null } | null = null
  /** Goes up with every listening session. A late answer from an old one is ignored. */
  let sessionNo = 0
  /** Goes up with every new sentence, answer or edit. A late answer for old words is ignored. */
  let turn = 0
  const sentences = createSentences((s) => void readWords('', [], s))
  let autoRun: NodeJS.Timeout | undefined
  let quiet: NodeJS.Timeout | undefined
  let sessionEnd: NodeJS.Timeout | undefined
  let backToReady: NodeJS.Timeout | undefined

  function set(patch: Partial<AppState>): void {
    state = { ...state, ...patch }
    deps.onState(state)
  }

  const questionOpen = () => state.phase === 'review' || state.phase === 'confirm'
  /** The number of the offer on screen. */
  const openOffer = () => (questionOpen() && state.action ? state.action.id : null)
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
      leaveClip()
      set({ phase: 'idle', action: null, autoRunAt: null, message: 'Listening stopped after 3 minutes without signing.', fix: null })
    }, QUIET_LIMIT_MS)
  }

  function addHistory(entry: Omit<HistoryEntry, 'id' | 'at'>): string {
    const id = randomUUID()
    const older = state.history.map((h) => ({ ...h, canUndo: entry.canUndo ? false : h.canUndo }))
    set({ history: [{ id, at: Date.now(), ...entry }, ...older].slice(0, HISTORY_LIMIT) })
    return id
  }

  /** Runs something that can be stopped until it has its effect. */
  async function carryOut(run: (signal: AbortSignal) => Promise<RunResult>, problem: string): Promise<{ result: RunResult; stopped: boolean }> {
    const stop = new AbortController()
    running.add(stop)
    // `async` also catches what breaks before the first await.
    const result = await (async () => run(stop.signal))().catch(() => ({ ok: false, message: problem }))
    running.delete(stop)
    return { result, stopped: stop.signal.aborted && !result.ok }
  }

  function stopActions(): void {
    for (const stop of running) stop.abort()
  }

  /** Has the server hang up and give back the credit it held. It only ends calls that it knows. */
  function endCall(): void {
    if (!call) return
    const { id, known } = call
    call = null
    const end = () => deps.server.endCall(id).catch(() => undefined)
    if (known) void known.then(end)
    else void end()
  }

  /** Nothing from before this moment may run, be answered or be read any more. */
  function dropEverything(): void {
    turn++
    clearTimers()
    stopActions()
    sentences.clear()
    clearTimeout(sessionEnd)
    shown = null
    endCall()
  }

  /** Closes the call without touching what is on screen. */
  function endSession(): void {
    sessionNo++
    dropEverything()
    clearTimeout(quiet)
    if (state.listening) deps.media({ type: 'disconnect' })
    set({ listening: false, signing: false, avatarSigning: false, queuePosition: null })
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
    turn++
    giveUpOffer()
    const mine = ++sessionNo
    set({ phase: 'connecting', listening: true, mode: 'live', message: null, fix: null, action: null, autoRunAt: null, transcript: null })
    deps.onEvent('connect')
    const { handsFree, avatarOn, avatarId, cameraId } = deps.settings()
    try {
      const s = await deps.server.session({ handsFree, avatar: avatarOn ? avatarId : null })
      if (mine !== sessionNo) return
      deps.media({ type: 'connect', clientSecret: s.clientSecret, iceServers: s.iceServers, cameraId, clipUrl: clip?.url ?? null, handsFree, fps: s.fps })
      sessionEnd = setTimeout(() => fail(PROBLEMS.session_expired!.message, 'retry'), s.maxSeconds * 1000)
      touch()
    } catch (e) {
      if (mine !== sessionNo) return
      const code = e instanceof ServerError ? e.code : 'offline'
      fail(e instanceof ServerError ? e.message : 'SignOS could not reach its server.', code === 'bad_code' ? 'open_settings' : code === 'daily_limit' || code === 'budget_reached' ? null : 'retry')
    }
  }

  /** A clip is for one session. After it, Start means the camera. */
  function leaveClip(): void {
    clip = null
    set({ source: 'camera', synthetic: false })
  }

  function stopListening(): void {
    endSession()
    leaveClip()
    set({ phase: 'idle', action: null, autoRunAt: null, message: null, fix: null })
  }

  function startRecordingMode(): void {
    dropEverything()
    deps.media({ type: 'disconnect' })
    deps.media({ type: 'open_recorder', cameraId: deps.settings().cameraId, clipUrl: clip?.url ?? null })
    set({
      mode: 'upload',
      // Until the camera is open, there is nothing to sign to.
      phase: 'connecting',
      signing: false,
      avatarSigning: false,
      action: null,
      autoRunAt: null,
      queuePosition: null,
      message: 'Live reading is not available right now.'
    })
    touch()
  }

  function holdAutoRun(): void {
    clearTimeout(autoRun)
    if (state.autoRunAt !== null) set({ autoRunAt: null })
  }

  function signingStarted(): void {
    touch()
    sentences.start(openOffer(), deps.captureTarget(), state.synthetic)
    clearTimeout(backToReady)
    deps.onEvent('signing_started')
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    if (questionOpen()) {
      holdAutoRun()
      set({ signing: true, message: 'Reading your answer.' })
      return
    }
    turn++
    segments = []
    hands = null
    set({ phase: 'signing', signing: true, transcript: { text: '', final: false, edited: false, canSendFeedback: false }, action: null, message: null, fix: null })
  }

  function signingStopped(moved: HandPoints[] | null): void {
    touch()
    sentences.stop(moved)
    deps.onEvent('signing_stopped')
    set({ signing: false, ...(state.phase === 'signing' && { phase: 'finishing' as const }) })
  }

  async function show(view: Omit<ActionView, 'id'>, prepared: Extract<Prepared, { ok: true }>): Promise<void> {
    clearTimers()
    shown = prepared
    const id = ++offers
    const { autoRunSeconds, avatarOn } = deps.settings()
    // Someone who is signing has not read the question yet, so it waits for them.
    const auto = !view.needsYes && autoRunSeconds > 0 && !sentences.signing()
    set({
      phase: view.needsYes ? 'confirm' : 'review',
      action: { id, ...view },
      autoRunAt: auto ? Date.now() + autoRunSeconds * 1000 : null,
      targetWindow: prepared.targetWindow,
      message: null,
      fix: null
    })
    deps.onEvent('action_shown')
    if (auto) autoRun = setTimeout(() => void confirm(id, true), autoRunSeconds * 1000)
    if (avatarOn && state.listening && state.mode === 'live') deps.media({ type: 'sign', text: view.question })
  }

  /** An open question that something else takes the place of. */
  function giveUpOffer(): void {
    clearTimers()
    if (openOffer() !== null) addHistory({ sentence: state.transcript?.text ?? '', title: state.action!.title, outcome: 'cancelled', canUndo: false })
    shown = null
  }

  function unclear(message: string, alike: string[] = []): void {
    shown = null
    set({ phase: 'unclear', action: null, autoRunAt: null, message, fix: null, alike })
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
    const { needsYes, warnings } = assess(action, { by, targetWindow: prepared.targetWindow, program: prepared.program ?? null })
    await show({ action, title: prepared.title, question: prepared.question, warnings, details: detailsOf(action), needsYes, by }, prepared)
  }

  async function offerUndo(by: InterpretedBy): Promise<void> {
    if (!lastUndo) return unclear('There is nothing to undo.')
    const offered = lastUndo
    const { undo } = offered
    const plainTitle = describeAction({ type: 'undo' }, null).title
    const title = undo.needsYes ? undo.title : `${plainTitle}: ${undo.title}`
    const safety = assess({ type: 'undo' }, { by, targetWindow: null })
    await show(
      { action: { type: 'undo' }, title, question: `${title}?`, warnings: [...undo.warnings, ...safety.warnings], details: [], needsYes: undo.needsYes || safety.needsYes, by },
      { ok: true, title, question: `${title}?`, targetWindow: null, run: (signal) => runUndo(offered, signal) }
    )
  }

  async function runUndo(offered: NonNullable<typeof lastUndo>, signal: AbortSignal): Promise<Result> {
    if (lastUndo !== offered) return { ok: false, message: 'Another action ran since then, so nothing was undone.' }
    const { undo, historyId } = offered
    lastUndo = null
    const result = await (async () => undo.run(signal))().catch(() => ({ ok: false, message: 'That could not be undone.' }))
    set({
      // Another action may have ended while this one ran.
      canUndo: lastUndo !== null,
      history: state.history.map((h) => (h.id === historyId ? { ...h, canUndo: false, outcome: result.ok ? 'undone' : h.outcome } : h))
    })
    return result
  }

  interface Said {
    text: string
    segments: Segment[]
    target: TargetWindow | null
    hands: HandPoints[] | null
    synthetic: boolean
    edited: boolean
    /** The user picked this from the sentences that move alike. */
    picked?: boolean
  }

  /** The words on screen, the segments a correction would go to, the moves and the window they are about always change together. */
  function showWords(said: Said): void {
    segments = said.segments
    target = said.target
    hands = said.hands
    synthetic = said.synthetic
    set({ transcript: { text: said.text, final: true, edited: said.edited, canSendFeedback: canCorrect() } })
  }

  /** `asking` means the words can answer the question on screen. If not, they are a new command. */
  async function understand(said: Said, asking: boolean): Promise<void> {
    const { text } = said
    const mine = ++turn
    if (!asking) {
      giveUpOffer()
      showWords(said)
      set({ phase: 'thinking', action: null, autoRunAt: null, message: null, fix: null })
    }
    const { shortcuts, useClaude } = deps.settings()
    const meaning = await interpret(text, {
      shortcuts,
      questionOpen: asking,
      signedLike: said.hands && !said.edited ? deps.examples.match(said.hands) : null,
      askClaude: useClaude && deps.hasAccess() && !asking ? (s) => deps.server.interpret(s) : null
    })
    if (mine !== turn) return

    if (meaning.kind === 'answer') return meaning.yes ? confirm(state.action?.id) : cancel()
    if (meaning.kind === 'action') {
      if (asking) {
        giveUpOffer()
        showWords(said)
        // The old question must not take an answer while the new one is made ready.
        set({ phase: 'thinking', action: null, autoRunAt: null, message: null })
      }
      if (meaning.sentence) set({ transcript: { text: meaning.sentence, heard: text, final: true, edited: false, canSendFeedback: false } })
      return offer(meaning.action, said.picked ? 'moves' : meaning.by, mine)
    }
    if (asking) return set({ message: `SignOS read "${text}". Sign yes or no, or use the buttons.` })
    unclear(
      meaning.reason === 'helper_unavailable'
        ? 'SignOS does not know this sentence. Try simpler words, such as "open Chrome".'
        : 'This does not look like something SignOS can do, so nothing ran.',
      said.hands && !said.edited && !saysNot(text) ? deps.examples.alike(said.hands) : []
    )
  }

  /** Corrections are per segment, so only a one-segment sentence can be corrected as a whole. */
  const canCorrect = () => deps.settings().sendFeedback && segments.length === 1

  /** The final words of one sentence, which is over now. */
  async function readWords(raw: string, segs: Segment[], s: Sentence): Promise<void> {
    if (!sentences.handsBusy() && state.signing) set({ signing: false })
    const open = openOffer()
    if (s.dropped || (s.offer !== null && s.offer !== open)) return
    // A line break stays in, so the rules can refuse the sentence.
    const text = raw.trim().replace(/ {2,}/g, ' ')
    if (!text && !(s.hands && deps.examples.match(s.hands))) {
      if (open !== null) set({ message: 'No words came through. Sign yes or no, or use the buttons.' })
      // The user may be signing the next sentence already.
      else if (!sentences.newest()) set({ phase: 'ready', transcript: null, message: 'No words came through. Check that your hands and face are in view, then sign again.' })
      return
    }
    if (open !== null && s.offer === null && readAnswer(text) !== null) {
      return set({ message: 'This question came up after you started to sign. Sign yes or no now, or use the buttons.' })
    }
    if (open !== null && s.unsure && readAnswer(text) !== null) {
      return set({ message: 'That answer may belong to the question before this one. Sign yes or no again, or use the buttons.' })
    }
    await understand({ text, segments: segs, target: s.target, hands: s.hands, synthetic: s.synthetic, edited: false }, s.offer !== null)
  }

  /** Runs the action on screen. An answer that names another offer does nothing. */
  async function confirm(offerId?: number, byItself = false): Promise<void> {
    const prepared = shown
    const view = state.action
    if (!prepared || !view || !questionOpen() || (offerId !== undefined && offerId !== view.id)) return
    clearTimers()
    sentences.drop()
    shown = null
    const mine = ++turn
    const order = view.action.type === 'undo' ? 0 : ++started
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    set({ phase: 'running', autoRunAt: null, message: null })
    const sentence = state.transcript?.text ?? ''
    const moved = hands
    const { result, stopped } = await carryOut(prepared.run, 'That did not work. Nothing else was changed.')
    if (order > 0) {
      const newest = order > ended
      const undo = newest ? result.undo : undefined
      const id = addHistory({ sentence, title: view.title, outcome: result.ok ? 'done' : stopped && !result.undo ? 'cancelled' : 'failed', message: result.message, canUndo: undo !== undefined })
      if (newest) {
        ended = order
        lastUndo = undo ? { undo, historyId: id } : null
        set({ canUndo: lastUndo !== null, history: state.history.map((h) => (h.id === id ? h : { ...h, canUndo: false })) })
      }
    }
    // Only a Yes proves that these moves mean this sentence. A generated clip is not the user.
    if (result.ok && !byItself && moved && !synthetic && deps.settings().learnSigns) deps.examples.learn(sentence, moved)
    if (mine !== turn) return
    if (stopped) return set({ phase: restPhase(), action: null, message: result.message, fix: null })
    set({ phase: result.ok ? 'done' : 'failed', message: result.message, fix: null })
    if (result.ok) backToReady = setTimeout(() => mine === turn && set({ phase: restPhase(), action: null }), DONE_FOR_MS)
  }

  function cancel(): void {
    stopActions()
    if (!questionOpen()) {
      if (state.phase === 'unclear' || state.phase === 'failed' || state.phase === 'thinking') {
        turn++
        set({ phase: restPhase(), action: null, transcript: null, message: null, fix: null })
      }
      return
    }
    sentences.drop()
    turn++
    if (state.avatarSigning) deps.media({ type: 'stop_signing' })
    giveUpOffer()
    set({ phase: restPhase(), action: null, autoRunAt: null, message: 'Dropped. Nothing ran.' })
  }

  async function typed(text: string, edited: boolean): Promise<void> {
    const clean = text.replace(/\s+$/, '').slice(0, 1000)
    if (!clean.trim()) return
    touch()
    // What the user wrote counts, not what they were signing before.
    sentences.drop()
    const picked = edited && state.phase === 'unclear' && state.alike.some((s) => plain(s) === plain(clean))
    await understand({ text: clean, edited, picked, ...(edited ? { segments, target, hands, synthetic } : { segments: [], target: deps.captureTarget(), hands: null, synthetic: false }) }, false)
  }

  function recordingFailed(message: string, s: Sentence | null): void {
    if (!sentences.handsBusy()) set({ signing: false })
    if (!s || s.dropped) return
    if (questionOpen()) set({ message })
    else if (!sentences.newest()) set({ phase: 'failed', message, fix: null })
  }

  function recorded(data: ArrayBuffer, mimeType: string): void {
    const s = sentences.recorded()
    if (!s) return
    if (s.dropped) return sentences.close(s)
    deps.server.translate(data, mimeType).then(
      (r) => {
        if (s.dropped) return
        finalWords(r.text, r.segments, s)
      },
      (err: unknown) => {
        if (s.dropped) return
        sentences.close(s)
        recordingFailed(err instanceof ServerError ? err.message : 'That recording could not be read. Sign it again.', s)
      }
    )
  }

  function finalWords(text: string, segs: Segment[], s: Sentence | null): void {
    touch()
    deps.onEvent('final')
    if (!s) return
    sentences.close(s)
    void readWords(text, segs, s)
  }

  function opened(id: string): void {
    const mine: NonNullable<typeof call> = { id, known: null }
    call = mine
    const tell = async (triesLeft: number): Promise<void> => {
      try {
        await deps.server.registerCall(id)
      } catch {
        if (call !== mine) return
        // The server ends calls that run too long or too expensive, so one it does not know about must not go on.
        if (triesLeft === 0) return fail(PROBLEMS.connection_lost!.message, 'retry')
        await new Promise((r) => setTimeout(r, TELL_AGAIN_MS))
        if (call === mine) await tell(triesLeft - 1)
      }
    }
    mine.known = tell(2).then(() => void (mine.known = null))
  }

  function onMedia(e: MediaEvent): void {
    if (e.type === 'source') return
    if (!state.listening) return
    switch (e.type) {
      case 'call_opened':
        deps.onEvent('call_opened')
        opened(e.callId)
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
        signingStopped(e.hands ?? null)
        break
      case 'signing_refused': {
        const s = sentences.refuse()
        set({ signing: false })
        if (s) void readWords('', [], s)
        break
      }
      case 'recorder_ready':
        if (state.mode === 'upload' && state.phase === 'connecting') set({ phase: 'ready' })
        break
      case 'partial': {
        deps.onEvent('partial')
        touch()
        const s = sentences.heard(e.itemId)
        if (s && s === sentences.newest() && (state.phase === 'signing' || state.phase === 'finishing'))
          set({ transcript: { text: e.text, final: false, edited: false, canSendFeedback: false } })
        break
      }
      case 'final':
        finalWords(e.text, e.segments, sentences.finish(e.itemId))
        break
      case 'avatar':
        if (e.signing) deps.onEvent('avatar_started')
        set({ avatarSigning: e.signing })
        break
      case 'recorded':
        recorded(e.data, e.mimeType)
        break
      case 'error': {
        deps.onEvent('error')
        if (e.code === 'recording_failed') return recordingFailed(NOT_RECORDED, sentences.recordingFailed())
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
      if (state.mode === 'upload' && state.signing) return
      // Before the recorder is asked, so a recorder that fails at once has a sentence to report about.
      if (state.mode === 'upload') signingStarted()
      deps.media({ type: 'start_sentence' })
    },
    endSentence(): void {
      deps.media({ type: 'end_sentence' })
      if (state.mode === 'upload' && state.signing) signingStopped(null)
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
        giveUpOffer()
        await offerUndo('rules')
        return { ok: true, message: 'Check the question first.' }
      }
      const offered = lastUndo
      const mine = turn
      const { result } = await carryOut((signal) => runUndo(offered, signal), 'That could not be undone.')
      if (mine === turn) set({ message: result.message })
      return { ok: result.ok, message: result.message }
    },
    clearHistory(): void {
      set({ history: [] })
    },
    async sendFeedback(correction: string): Promise<Result> {
      const text = correction.replace(/\s+/g, ' ').trim()
      const segment = segments[0]
      if (!deps.settings().sendFeedback) return { ok: false, message: 'Sending corrections is turned off in settings.' }
      if (!state.transcript || !segment || segments.length !== 1 || !text) return { ok: false, message: 'This sentence cannot be corrected.' }
      try {
        await deps.server.feedback({ segmentId: segment.id, rating: 'bad', correction: text })
      } catch (e) {
        return { ok: false, message: e instanceof ServerError ? e.message : 'The correction could not be sent.' }
      }
      // The next sentence may be on screen by now.
      if (segments[0] !== segment) return { ok: true, message: 'Correction sent to Sign-Speak. Thank you.' }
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
      const goOn = state.listening
      if (goOn) stopListening()
      else leaveClip()
      if (goOn) void startListening()
    },
    hotkeyTaken(taken: boolean): void {
      if (taken !== state.hotkeyTaken) set({ hotkeyTaken: taken })
    },
    accessChanged(): void {
      if (!state.listening) set({ mode: deps.hasAccess() ? 'live' : 'practice', ...(state.phase === 'failed' && { phase: 'idle' as const, message: null, fix: null }) })
    },
    onMedia
  }
}

export type Controller = ReturnType<typeof createController>
