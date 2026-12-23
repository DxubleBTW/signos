import { watchHands } from './hands'
import { setStream } from './streams'
import type { MediaEnv, VideoSource } from './session'

/** The browser parts that the call needs: camera, test clips on a canvas, and recording. */

const SIZE = { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }

async function openCamera(cameraId: string | null): Promise<VideoSource> {
  const open = (video: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio: false, video })
  const stream = await (cameraId
    ? open({ ...SIZE, deviceId: { exact: cameraId } }).catch((e: unknown) => {
        // The chosen camera is unplugged. Any other problem would come back anyway.
        if (e instanceof DOMException && e.name === 'OverconstrainedError') return open(SIZE)
        throw e
      })
    : open(SIZE))
  return { stream, play: () => undefined, swap: async () => undefined, stop: () => stream.getTracks().forEach((t) => t.stop()) }
}

/** Draws the clip on a canvas, so the camera track stays alive before, between and after clips. */
async function openClip(clipUrl: string): Promise<VideoSource> {
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  const ctx = canvas.getContext('2d')!
  let objectUrl = ''

  async function load(url: string): Promise<void> {
    const res = await fetch(url)
    if (!res.ok) throw new Error('clip not found')
    video.pause()
    URL.revokeObjectURL(objectUrl)
    objectUrl = URL.createObjectURL(await res.blob())
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => resolve()
      video.onerror = () => reject(new Error('clip cannot be played'))
      video.src = objectUrl
    })
  }
  function draw(): void {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    const scale = Math.min(canvas.width / video.videoWidth, canvas.height / video.videoHeight)
    const w = video.videoWidth * scale
    const h = video.videoHeight * scale
    ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h)
  }

  await load(clipUrl)
  draw()
  const timer = setInterval(draw, 1000 / 30)
  const stream = canvas.captureStream(30)
  return {
    stream,
    play({ onStart, onEnd }) {
      video.currentTime = 0
      video.onended = onEnd
      onStart()
      void video.play().catch(onEnd)
    },
    swap: load,
    stop() {
      clearInterval(timer)
      video.onended = null
      video.pause()
      URL.revokeObjectURL(objectUrl)
      stream.getTracks().forEach((t) => t.stop())
    }
  }
}

function record(stream: MediaStream, onProblem: () => void) {
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 1_500_000 })
  const parts: Blob[] = []
  recorder.ondataavailable = (e) => parts.push(e.data)
  const file = new Promise<{ mimeType: string; data: ArrayBuffer }>((resolve, reject) => {
    recorder.onstop = () => new Blob(parts).arrayBuffer().then((data) => resolve({ mimeType: 'video/webm', data }), reject)
    recorder.onerror = () => {
      reject(new Error('recording failed'))
      onProblem()
    }
  })
  file.catch(() => undefined)
  recorder.start(500)
  return {
    stop() {
      // It stops by itself when the camera goes away.
      if (recorder.state !== 'inactive') recorder.stop()
      return file
    }
  }
}

export const browserEnv = (): MediaEnv => ({
  Peer: RTCPeerConnection,
  fetch: (url, init) => fetch(url, init),
  openCamera,
  openClip,
  record,
  show: setStream,
  watchHands,
  now: () => performance.now()
})
