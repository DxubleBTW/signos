import { HandLandmarker } from '@mediapipe/tasks-vision'
import type { Point } from './motion'

/** Runs the hand tracker off the window's thread, because loading it takes seconds. */

export type ToWorker = { base: string } | { picture: ImageBitmap; at: number }
export type FromWorker = { ready: boolean } | { hands: Point[][]; at: number }

/** The tracker library reports its use to Google. The page policy blocks that too. This keeps it from even trying. */
const realFetch = self.fetch.bind(self)
self.fetch = (input, init) => (new URL(input instanceof Request ? input.url : input, self.location.href).origin === self.location.origin ? realFetch(input, init) : Promise.reject(new TypeError('blocked')))

let tracker: HandLandmarker | null = null
const tell = (m: FromWorker) => postMessage(m)

async function load(base: string): Promise<void> {
  const file = (name: string) => new URL(name, base).href
  const fileset = { wasmLoaderPath: file('vision_wasm_module_internal.js'), wasmBinaryPath: file('vision_wasm_module_internal.wasm') }
  const open = (delegate: 'GPU' | 'CPU') =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: file('hand_landmarker.task'), delegate },
      canvas: new OffscreenCanvas(1, 1),
      runningMode: 'VIDEO',
      numHands: 2
    })
  tracker = await open('CPU')
  // The first picture is slow, so it is a blank one.
  tracker.detectForVideo(await createImageBitmap(new ImageData(64, 64)), performance.now())
}

onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if ('base' in data)
    return void load(data.base).then(
      () => tell({ ready: true }),
      () => tell({ ready: false })
    )
  const hands = tracker?.detectForVideo(data.picture, performance.now()).landmarks.map((hand) => hand.map(({ x, y }) => ({ x, y }))) ?? []
  data.picture.close()
  tell({ hands, at: data.at })
}
