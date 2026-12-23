import type { FromWorker, ToWorker } from './hands.worker'
import { createMotion, type Point } from './motion'
import type { Hands } from './turns'

/**
 * Finds the hands in the camera picture, on this PC. Nothing leaves it: the model and the code ship with the app,
 * and the page policy blocks every address except Sign-Speak's.
 */

export interface HandFrame extends Hands {
  /** 21 points for each hand, from 0 to 1 across the picture. */
  hands: Point[][]
}

/** The camera and test clips are both 4:3. */
export const WIDE = 4 / 3

/** The same points with one unit for both axes. */
export const square = (hand: Point[]): Point[] => hand.map((p) => ({ x: p.x * WIDE, y: p.y }))

const FRAME_MS = 1000 / 20
const NONE: HandFrame = { seen: 0, motion: 0, hands: [] }

const listeners = new Set<(frame: HandFrame) => void>()
let tracker: Promise<Worker> | null = null

/** For the UI. Calls back about 20 times a second while the camera is on. */
export function onHands(cb: (frame: HandFrame) => void): () => void {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

export function showHands(frame: HandFrame): void {
  for (const listener of listeners) listener(frame)
}

/** Loads the tracker ahead of time, so it is ready for the first sentence. */
export function loadHands(): Promise<Worker> {
  tracker ??= new Promise<Worker>((resolve, reject) => {
    const worker = new Worker(new URL('./hands.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => ('ready' in data && data.ready ? resolve(worker) : reject(new Error('hand tracking did not load')))
    worker.onerror = () => reject(new Error('hand tracking did not load'))
    worker.postMessage({ base: new URL('hands/', document.baseURI).href } satisfies ToWorker)
  })
  return tracker
}

/** Watches a camera stream until the returned function is called. Without the tracker, it never calls back. */
export function watchHands(stream: MediaStream, cb: (frame: HandFrame) => void): () => void {
  const video = document.createElement('video')
  video.muted = true
  video.srcObject = stream
  void video.play().catch(() => undefined)
  let timer: ReturnType<typeof setInterval> | undefined
  let open = true

  const tell = (frame: HandFrame): void => {
    cb(frame)
    showHands(frame)
  }
  void loadHands().then(
    (worker) => {
      if (!open) return
      const motion = createMotion()
      let last = -1
      let busy = false
      worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        busy = false
        if (!open || !('hands' in data)) return
        tell({ seen: data.hands.length, motion: motion(data.hands.map(square), data.at), hands: data.hands })
      }
      timer = setInterval(() => {
        if (busy || video.readyState < 2 || video.currentTime === last) return
        last = video.currentTime
        busy = true
        const at = performance.now()
        createImageBitmap(video).then(
          (picture) => worker.postMessage({ picture, at } satisfies ToWorker, [picture]),
          () => (busy = false)
        )
      }, FRAME_MS)
    },
    () => undefined
  )
  return () => {
    open = false
    clearInterval(timer)
    video.srcObject = null
    showHands(NONE)
  }
}
