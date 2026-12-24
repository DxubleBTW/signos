import { GLOBAL_KEYS } from '@shared/actions'
import type { Action, ActionType, KeyCommand } from '@shared/actions'
import type { AppState, Phase } from '@shared/state'
import { formatAccelerator } from './hotkey'

/**
 * Everything the overlay shows, worked out from AppState in one pure function.
 * Components only lay it out.
 */

/** How the window frame shows whether SignOS is watching. */
export type Frame = 'off' | 'starting' | 'live'

/** What fills the stage. With `avatar`, the self-view shrinks into the corner. `none`: the drawn hand. */
export type VideoLayout = 'none' | 'camera' | 'avatar'

export interface WordsView {
  text: string
  final: boolean
  edited: boolean
  editable: boolean
  label: string
}

export interface DecisionView {
  /** Goes back with a Yes, so it can only answer this question. */
  id: number
  kind: 'review' | 'confirm'
  title: string
  question: string
  yes: string
  warnings: string[]
  /** The whole text, when the question only shows the start of it. */
  details: { label: string; text: string }[]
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
const WORD_PHASES: Phase[] = ['signing', 'finishing', 'thinking', 'review', 'confirm', 'running', 'done', 'unclear', 'failed']
const EDITABLE: Phase[] = ['review', 'confirm', 'unclear']

const VERBS: Record<ActionType, string> = {
  open_app: 'open it',
  open_website: 'open it',
  web_search: 'search',
  type_text: 'type it',
  switch_window: 'switch',
  close_window: 'close it',
  volume: 'change it',
  set_volume: 'change it',
  open_file: 'open it',
  draft_email: 'write the draft',
  press_key: 'press it',
  click: 'press it',
  open_settings: 'open it',
  open_folder: 'open it',
  undo: 'undo it'
}
const KEY_VERBS: Partial<Record<KeyCommand, string>> = { copy: 'copy', paste: 'paste', select_all: 'select all', save: 'save', cut: 'cut', delete: 'delete it', print: 'print', close_tab: 'close it', lock: 'lock it' }

/** What the Yes button says. The question next to it has the details. */
export function yesWords(action: Action): string {
  return `Yes, ${(action.type === 'press_key' && KEY_VERBS[action.key]) || VERBS[action.type]}`
}

/** A headline of one sentence has no full stop. Two sentences keep theirs. */
function asTitle(s: string): string {
  return /[.?!]\s/.test(s) ? s : s.replace(/\.$/, '')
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
  const keyAction = action && (action.action.type === 'type_text' || action.action.type === 'click' || (action.action.type === 'press_key' && !GLOBAL_KEYS.has(action.action.key)))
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
      label: !t.final ? (t.text.trim() ? 'These words may change' : 'Waiting for the first words') : t.edited ? 'Your words, changed by you' : t.heard !== undefined ? 'Your signing' : 'Your words'
    }
  }

  // Decision
  let decision: DecisionView | null = null
  if ((phase === 'review' || phase === 'confirm') && action) {
    decision = {
      id: action.id,
      kind: phase,
      title: action.title,
      question: action.question,
      yes: yesWords(action.action),
      warnings: action.warnings,
      details: action.details,
      note:
        action.by === 'claude'
          ? 'Claude worked this out from your words. It may be wrong.'
          : action.by === 'shortcut'
            ? 'This comes from one of your shortcuts.'
            : action.by === 'moves' && t?.heard
              ? `Sign-Speak read "${t.heard}"`
              : null,
      goesTo
    }
  }

  // Video
  let video: VideoLayout
  if (listening && opts.avatarOn && (state.avatarSigning || (decision && state.mode === 'live'))) video = 'avatar'
  else if (listening && phase !== 'connecting' && phase !== 'waiting') video = 'camera'
  else video = 'none'
  // A synthetic clip must always be shown with its label, so never hide the video while one plays.
  if (video === 'none' && state.synthetic) video = 'camera'

  const videoLabel = state.synthetic ? 'Synthetic test clip' : state.source === 'clip' ? 'Video file, not the camera' : null

  // Sentence buttons: by hand when hands-free is off, and always in upload mode.
  const byHand = listening && (!opts.handsFree || state.mode === 'upload')
  let sentenceButton: 'start' | 'end' | null = null
  if (byHand) {
    // An answer to a question is a sentence too.
    if (state.signing || phase === 'signing') sentenceButton = 'end'
    else if (['ready', 'review', 'confirm', 'unclear', 'done', 'failed'].includes(phase)) sentenceButton = 'start'
  }
  const sentenceButtonMain = phase === 'ready' || sentenceButton === 'end'

  const hotkey = formatAccelerator(opts.hotkey)
  const message = state.message?.trim() ? state.message.trim() : null

  let heading = ''
  let detail: string | null = null
  let announce = ''
  const wordsSay = words?.final ? `Your words: ${endWithStop(words.text)} ` : ''

  switch (phase) {
    case 'idle':
      heading = practice ? 'Signing needs an access code.' : 'Your camera is off.'
      detail = practice
        ? 'Typing works without one.'
        : state.hotkeyTaken
          ? `Another app already uses ${hotkey}. Pick other keys in settings.`
          : `Press ${hotkey} in any app to start signing.`
      // `message` here is left over from `done` and was announced then.
      announce = practice ? 'Not listening. Only typing works for now.' : 'Not listening.'
      break
    case 'connecting':
      heading = 'Connecting.'
      detail = 'This takes a few seconds.'
      announce = 'Connecting.'
      break
    case 'waiting':
      heading = state.queuePosition ? `You are number ${state.queuePosition} in line.` : 'You are in line.'
      detail = 'Sign-Speak is busy right now. SignOS starts by itself when it is your turn.'
      announce = `Waiting in line at Sign-Speak.${state.queuePosition ? ` You are number ${state.queuePosition}.` : ''}`
      break
    case 'ready':
      heading = byHand ? 'Press Start sentence, then sign.' : 'Sign a command.'
      detail = 'For example: open Notepad, or turn the volume down.'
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
      heading = action?.question ?? 'Do this?'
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
      label: { open_settings: 'Open settings', retry: 'Try again', camera_permission: 'Open camera settings' }[state.fix]
    }
  }

  const modeNote =
    phase === 'idle'
      ? null
      : state.mode === 'practice'
      ? 'SignOS cannot read signs yet, because it has no access code. Typing works.'
      : state.mode === 'upload'
        ? 'Slower mode. SignOS records each sentence, then reads it. Press Start sentence and End sentence.'
        : null

  return {
    phase,
    listening,
    frame,
    status,
    heading: asTitle(heading),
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
