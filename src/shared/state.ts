import type { Action, InterpretedBy } from './actions'

/** The main process owns this state. Windows render it and send back intents. */

export type Phase =
  /** Not listening. */
  | 'idle'
  /** Getting a session and opening the camera. */
  | 'connecting'
  /** In Sign-Speak's waiting room. */
  | 'waiting'
  /** Live. Watching for the user to sign. */
  | 'ready'
  /** The user is signing. `transcript.text` updates live. */
  | 'signing'
  /** Signing stopped. Waiting for the final words. */
  | 'finishing'
  /** Turning the sentence into an action. */
  | 'thinking'
  /** An ordinary action is shown. It runs at `autoRunAt`, or on Yes if that is null. */
  | 'review'
  /** A risky action is shown. It only runs on Yes. */
  | 'confirm'
  | 'running'
  | 'done'
  /** The words did not match anything SignOS can do. The user can edit them. */
  | 'unclear'
  | 'failed'

export interface Transcript {
  text: string
  /** False while the words may still change. */
  final: boolean
  /** True after the user corrected the words by hand. */
  edited: boolean
  /** True if a correction for these words can still be sent to Sign-Speak. */
  canSendFeedback: boolean
}

export interface ActionView {
  action: Action
  /** For example "Open Chrome". */
  title: string
  /** A question for the confirm step, for example "Close Notepad?". */
  question: string
  /** What the user should know first, for example "Unsaved work may be lost." Empty for ordinary actions. */
  warnings: string[]
  needsYes: boolean
  by: InterpretedBy
}

export interface HistoryEntry {
  id: string
  at: number
  sentence: string
  title: string
  outcome: 'done' | 'cancelled' | 'failed' | 'undone'
  message?: string
  canUndo: boolean
}

export type InputSource = 'camera' | 'clip'

/** How the words are being read. `upload` is the slower record-then-translate path. */
export type RecognitionMode = 'live' | 'upload' | 'practice'

export interface AppState {
  phase: Phase
  /** True while a session is open or opening. Stays true through review, confirm, done and so on. */
  listening: boolean
  transcript: Transcript | null
  action: ActionView | null
  /** Epoch milliseconds. Null means it waits for Yes. */
  autoRunAt: number | null
  /** Position in Sign-Speak's waiting room, 1 is next. Null when unknown. */
  queuePosition: number | null
  /** One plain sentence about the result or the problem. */
  message: string | null
  /** What the user can do about a failure. */
  fix: 'open_settings' | 'retry' | 'camera_permission' | null
  /** The window that typing and key presses go to, for example "Untitled - Notepad". */
  targetWindow: string | null
  source: InputSource
  /** True while a generated test clip is playing. The UI must show a "Synthetic test clip" label. */
  synthetic: boolean
  mode: RecognitionMode
  avatarSigning: boolean
  canUndo: boolean
  history: HistoryEntry[]
}

export const initialState: AppState = {
  phase: 'idle',
  listening: false,
  transcript: null,
  action: null,
  autoRunAt: null,
  queuePosition: null,
  message: null,
  fix: null,
  targetWindow: null,
  source: 'camera',
  synthetic: false,
  mode: 'live',
  avatarSigning: false,
  canUndo: false,
  history: []
}
