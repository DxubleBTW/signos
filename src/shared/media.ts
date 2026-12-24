/** Messages between the main process and the media code that runs in the overlay window. */

import type { InputSource } from './state'

export interface IceServer {
  urls: string | string[]
  username?: string
  credential?: string
}

export type MediaCommand =
  | {
      type: 'connect'
      clientSecret: string
      iceServers: IceServer[]
      cameraId: string | null
      clipUrl: string | null
      handsFree: boolean
      /** Frames a second that Sign-Speak reads in this call. */
      fps: number
    }
  /** Swaps the test clip without opening a new call. */
  | { type: 'play_clip'; clipUrl: string }
  | { type: 'start_sentence' }
  | { type: 'end_sentence' }
  | { type: 'sign'; text: string }
  | { type: 'stop_signing' }
  | { type: 'disconnect' }
  /** Slower path: open the camera and record one sentence to a file. */
  | { type: 'open_recorder'; cameraId: string | null; clipUrl: string | null }

export interface Segment {
  id: string
  text: string
  start: number
  end: number
}

/** The hands in one picture: 21 points each, from 0 to 1 across it. */
export type HandPoints = { x: number; y: number }[][]

export type MediaEvent =
  | { type: 'call_opened'; callId: string }
  | { type: 'waiting'; position: number | null }
  | { type: 'admitted' }
  | { type: 'signing_started' }
  /** `hands` is how the hands moved in the sentence, when the tracker saw them. It stays on this PC. */
  | { type: 'signing_stopped'; hands?: HandPoints[] }
  /** The sentence that just started will not be read. No words follow. */
  | { type: 'signing_refused' }
  | { type: 'partial'; itemId: string; text: string }
  | { type: 'final'; itemId: string; text: string; segments: Segment[]; confidence: number | null; delayMs: number | null }
  | { type: 'avatar'; signing: boolean }
  | { type: 'usage'; inputSeconds: number }
  /** The camera is open, so a sentence can be recorded. */
  | { type: 'recorder_ready' }
  | { type: 'recorded'; mimeType: string; data: ArrayBuffer }
  | { type: 'source'; source: InputSource; ended: boolean }
  | { type: 'error'; code: string; fatal: boolean }
  | { type: 'ended'; reason: string }

export interface MediaBridge {
  onCommand(cb: (command: MediaCommand) => void): () => void
  emit(event: MediaEvent): void
}

declare global {
  interface Window {
    /** Only present in the overlay window. */
    signosMedia?: MediaBridge
  }
}
