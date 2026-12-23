import type { AppState, Phase } from '@shared/state'
import { formatAccelerator } from './hotkey'

/**
 * Everything the overlay shows, worked out from AppState in one pure function.
 * Components only lay it out.
 */

/** How the window frame shows whether SignOS is watching. */
export type Frame = 'off' | 'starting' | 'live'

/** `camera`: self-view large. `avatar`: avatar large, self-view small. `small`: self-view small. */
export type VideoLayout = 'none' | 'camera' | 'avatar' | 'small'

export interface WordsView {
  text: string
  final: boolean
  edited: boolean
  editable: boolean
  label: string
}

export interface DecisionView {
  kind: 'review' | 'confirm'
  title: string
  question: string
  yesLabel: string
  noLabel: string
  warnings: string[]
  /** Who worked out the action, when the user should know. */
  note: string | null
  goesTo: string | null
}

export type FixView = { kind: 'open_settings' | 'retry' | 'camera_permission'; label: string } | null

export interface OverlayView {
  phase: Phase
  listening: boolean
  frame: Frame
  /** The header word, readable from across a desk. */
  status: string
  heading: string
  detail: string | null
  /** A result or status sentence from the main process, for example "Opened Chrome." */
  message: string | null
  words: WordsView | null
  decision: DecisionView | null
  video: VideoLayout
  /** A label that must sit over the input video, or null. */
  videoLabel: string | null
  mirrorCamera: boolean
  goesTo: string | null
  fix: FixView
  /** Start or end sentence button, when the user marks sentences by hand. */
  sentenceButton: 'start' | 'end' | null
  /** True when the sentence button is the main thing to press. */
  sentenceButtonMain: boolean
  showStart: boolean
  showStop: boolean
  /** Practice mode: no access code, only typing works. */
  needsAccessCode: boolean
  modeNote: string | null
  showExamples: boolean
  hotkey: string
  /** One polite sentence for screen readers. It changes only when something worth saying happens. */
  announce: string
}

export interface ViewOptions {
  handsFree: boolean
  avatarOn: boolean
  hotkey: string
  autoRunSeconds: number
}

const STARTING: Phase[] = ['connecting', 'waiting']
const WATCHING: Phase[] = ['connecting', 'waiting', 'ready', 'signing', 'finishing']
const WORD_PHASES: Phase[] = ['signing', 'finishing', 'thinking', 'review', 'confirm', 'running', 'done', 'unclear', 'failed']
const EDITABLE: Phase[] = ['review', 'confirm', 'unclear']

export const EXAMPLE_SENTENCES = ['Open Chrome', 'Search for weather in Boston', 'Turn the volume down'] as const

/** "Open Chrome" becomes "open Chrome". Leaves "TV" alone. */
export function lowerFirst(s: string): string {
  const isUpper = (c: string) => c !== c.toLowerCase()
  const a = s.charAt(0)
  const b = s.charAt(1)
  if (!isUpper(a) || isUpper(b)) return s
  return a.toLowerCase() + s.slice(1)
}

export function yesLabel(title: string): string {
  return `Yes, ${lowerFirst(title)}`
}

function endWithStop(s: string): string {
  const t = s.trim()
  return /[.!?]$/.test(t) ? t : `${t}.`
}

export function overlayView(state: AppState, opts: ViewOptions): OverlayView {
  const { phase, listening } = state
  const practice = state.mode === 'practice'

  const frame: Frame = !listening ? 'off' : STARTING.includes(phase) ? 'starting' : 'live'
  const status = frame === 'live' ? 'Listening' : frame === 'starting' ? 'Starting' : 'Not listening'

  const action = state.action
  const keyAction = action && (action.action.type === 'type_text' || action.action.type === 'press_key')
  const goesTo = keyAction ? (state.targetWindow ?? 'a window with no name') : null

  // Words
  let words: WordsView | null = null
  const t = state.transcript
  if (t && WORD_PHASES.includes(phase) && (t.text.trim() !== '' || !t.final)) {
    words = {
      text: t.text,
      final: t.final,
      edited: t.edited,
      editable: t.final && EDITABLE.includes(phase),
      label: !t.final ? 'Reading. These words may change.' : t.edited ? 'Your words, changed by you' : 'Your words'
    }
  }

  // Decision
  let decision: DecisionView | null = null
  if ((phase === 'review' || phase === 'confirm') && action) {
    decision = {
      kind: phase,
      title: action.title,
      question: action.question,
      yesLabel: yesLabel(action.title),
      noLabel: 'No, cancel',
      warnings: action.warnings,
      note:
        action.by === 'claude'
          ? 'Claude worked this out from your words. It may be wrong.'
          : action.by === 'shortcut'
            ? 'This comes from one of your shortcuts.'
            : null,
      goesTo
    }
  }

  // Video
  let video: VideoLayout
  if (state.avatarSigning && opts.avatarOn && listening) video = 'avatar'
  else if (listening && WATCHING.includes(phase)) video = 'camera'
  else if (listening) video = 'small'
  else video = 'none'
  // A synthetic clip must always be shown with its label, so never hide the video while one plays.
  if (video === 'none' && state.synthetic) video = 'small'

  const videoLabel = state.synthetic ? 'Synthetic test clip' : state.source === 'clip' ? 'Video file, not the camera' : null

  // Sentence buttons: by hand when hands-free is off, and always in upload mode.
  const byHand = listening && (!opts.handsFree || state.mode === 'upload')
  let sentenceButton: 'start' | 'end' | null = null
  if (byHand) {
    if (phase === 'signing') sentenceButton = 'end'
    else if (['ready', 'review', 'confirm', 'unclear', 'done', 'failed'].includes(phase)) sentenceButton = 'start'
  }
  const sentenceButtonMain = phase === 'ready' || phase === 'signing'

  const hotkey = formatAccelerator(opts.hotkey)
  const message = state.message?.trim() ? state.message.trim() : null

  let heading = ''
  let detail: string | null = null
  let announce = ''
  const wordsSay = words?.final ? `Your words: ${endWithStop(words.text)} ` : ''

  switch (phase) {
    case 'idle':
      heading = practice ? 'Type a command below.' : 'SignOS is not watching your camera.'
      detail = practice ? null : `To start, press Start listening or ${hotkey}.`
      // `message` here is left over from `done` and was announced then.
      announce = practice ? 'Not listening. Only typing works for now.' : 'Not listening.'
      break
    case 'connecting':
      heading = 'Connecting to Sign-Speak and turning on your camera.'
      announce = 'Connecting.'
      break
    case 'waiting':
      heading = state.queuePosition ? `You are number ${state.queuePosition} in line.` : 'You are in line.'
      detail = 'Sign-Speak is busy right now. SignOS starts by itself when it is your turn.'
      announce = `Waiting in line at Sign-Speak.${state.queuePosition ? ` You are number ${state.queuePosition}.` : ''}`
      break
    case 'ready':
      heading = byHand ? 'Press Start sentence, then sign.' : 'Sign a command.'
      detail = 'Keep your hands and face inside the picture.'
      announce = byHand ? 'Listening. Press Start sentence, then sign.' : 'Listening. Sign a command.'
      break
    case 'signing':
      heading = 'Reading your signs.'
      detail = byHand ? 'Press End sentence when you finish.' : 'Put your hands down when you finish.'
      announce = 'Reading your signs.'
      break
    case 'finishing':
      heading = 'Getting the last words.'
      announce = 'Getting the last words.'
      break
    case 'thinking':
      heading = 'Working out what to do.'
      announce = `${wordsSay}Working out what to do.`
      break
    case 'review': {
      heading = action?.title ?? 'Check this'
      const when =
        state.autoRunAt !== null && opts.autoRunSeconds > 0
          ? `It runs by itself in ${opts.autoRunSeconds} seconds. Choose No to stop it.`
          : 'Choose Yes or No.'
      announce = message
        ? endWithStop(message)
        : `${wordsSay}${endWithStop(heading)} ${when}`
      break
    }
    case 'confirm':
      heading = action?.question ?? 'Do this?'
      announce = message
        ? endWithStop(message)
        : `${wordsSay}${endWithStop(heading)} ${(action?.warnings ?? []).map((w) => `Warning: ${endWithStop(w)}`).join(' ')} Choose Yes or No.`.replace(/\s+/g, ' ').trim()
      break
    case 'running':
      heading = 'Doing it now.'
      detail = action?.title ?? null
      announce = `Doing it now. ${action ? endWithStop(action.title) : ''}`.trim()
      break
    case 'done':
      heading = message ?? 'Done.'
      announce = endWithStop(heading)
      break
    case 'unclear':
      heading = message ?? 'SignOS does not know what to do with these words.'
      detail = 'Change the words, or sign it another way.'
      announce = `${endWithStop(heading)} ${wordsSay}You can change the words.`
      break
    case 'failed':
      heading = message ?? 'Something went wrong.'
      announce = endWithStop(heading)
      break
  }

  // These phases put `message` in the heading or the announcement already.
  const messageShown = ['idle', 'ready', 'review', 'confirm'].includes(phase) ? message : null

  let fix: FixView = null
  if (phase === 'failed' && state.fix) {
    fix = {
      kind: state.fix,
      label: { open_settings: 'Open settings', retry: 'Try again', camera_permission: 'Check camera settings' }[state.fix]
    }
  }

  const modeNote =
    state.mode === 'practice'
      ? 'Practice mode. There is no access code yet, so SignOS cannot read signs. You can still type commands.'
      : state.mode === 'upload'
        ? 'Slower mode. SignOS records each sentence, then reads it. Press Start sentence and End sentence.'
        : null

  return {
    phase,
    listening,
    frame,
    status,
    heading,
    detail,
    message: messageShown,
    words,
    decision,
    video,
    videoLabel,
    mirrorCamera: state.source === 'camera',
    goesTo,
    fix,
    sentenceButton,
    sentenceButtonMain,
    showStart: !listening && !practice,
    showStop: listening,
    needsAccessCode: practice,
    modeNote,
    showExamples: phase === 'unclear',
    hotkey,
    announce
  }
}

/** Seconds left and how much of the bar to fill. Null when nothing will run by itself. */
export function countdown(
  autoRunAt: number | null,
  now: number,
  autoRunSeconds: number
): { secondsLeft: number; fraction: number } | null {
  if (autoRunAt === null) return null
  const msLeft = Math.max(0, autoRunAt - now)
  const total = Math.max(1, autoRunSeconds) * 1000
  return { secondsLeft: Math.ceil(msLeft / 1000), fraction: Math.min(1, msLeft / total) }
}
