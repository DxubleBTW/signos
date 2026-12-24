import type { HandPoints } from './media'
import type { AppState } from './state'
import type { Settings } from './settings'

export type PanelPage = 'settings' | 'signs' | 'shortcuts' | 'history' | 'onboarding'

export interface Result {
  ok: boolean
  /** One plain sentence to show the user. */
  message: string
}

export interface AccessStatus {
  hasCode: boolean
  /** Null until the server has answered once. */
  sessionsLeftToday: number | null
}

export interface Signs {
  /** Commands worth teaching. `clip` is a generated avatar signing it. */
  commands: { sentence: string; clip: string | null }[]
  /** What the user taught, and with how many examples. */
  taught: { sentence: string; times: number }[]
}

/** `window.signos`, exposed by the preload script to our own windows. */
export interface SignosApi {
  getState(): Promise<AppState>
  /** Calls back with every new state. Returns a function that stops it. */
  onState(cb: (state: AppState) => void): () => void

  startListening(): Promise<void>
  stopListening(): Promise<void>
  /** Marks the start or end of a sentence by hand, when hands-free is off. */
  startSentence(): Promise<void>
  endSentence(): Promise<void>

  /** Yes. Runs the action that is shown, if its `id` still is `offerId`. */
  confirm(offerId: number): Promise<void>
  /** No. Drops the action that is shown. */
  cancel(): Promise<void>
  /** Stops the countdown, for example when the user starts to edit the words. */
  holdAutoRun(): Promise<void>
  /** Replaces the words and works out the action again. Nothing runs until it is shown again. */
  editTranscript(text: string): Promise<void>
  /** Works even when not listening, so SignOS can be used and tested by typing. */
  submitText(text: string): Promise<void>
  undo(): Promise<Result>
  clearHistory(): Promise<void>
  /** Sends the user's corrected words to Sign-Speak. Fails unless `sendFeedback` is on. */
  sendFeedback(correction: string): Promise<Result>

  getSettings(): Promise<Settings>
  updateSettings(patch: Partial<Settings>): Promise<Result>
  onSettings(cb: (settings: Settings) => void): () => void

  getAccess(): Promise<AccessStatus>
  /** Checks the code with the server, then stores it encrypted for this Windows user. */
  setAccessCode(code: string): Promise<Result>

  /** Lets go of the global hotkey while the user records a new one, so pressing it does not start listening. */
  pauseHotkey(paused: boolean): Promise<void>

  /** Installed app names, for the shortcut editor. */
  listApps(): Promise<string[]>
  /** Test input: play a video file in place of the camera. */
  chooseTestClip(): Promise<Result>
  /** Built-in generated clips, shown with a synthetic label. */
  listSampleClips(): Promise<{ id: string; title: string }[]>
  playSampleClip(id: string): Promise<Result>
  useCamera(): Promise<void>

  listSigns(): Promise<Signs>
  /** Remembers on this PC how the user signs a command. */
  teachSign(sentence: string, hands: HandPoints[]): Promise<Result>
  /** The command SignOS would take these moves for, or null. */
  matchSign(hands: HandPoints[]): Promise<string | null>
  /** Null forgets all of them. */
  forgetSigns(sentence: string | null): Promise<void>

  /** Opens the Windows page where the user allows camera access. */
  openCameraSettings(): Promise<void>

  openPanel(page: PanelPage): Promise<void>
  closePanel(): Promise<void>
  /** How tall the overlay's card is now, in CSS pixels. Clicks outside the card go to the app behind it. */
  setCardHeight(height: number): Promise<void>
  hideOverlay(): Promise<void>
}

declare global {
  interface Window {
    signos: SignosApi
  }
}
