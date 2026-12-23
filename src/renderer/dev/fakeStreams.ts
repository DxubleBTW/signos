/**
 * Two generated clips stand in for the camera and the avatar, so the gallery shows moving pictures and
 * real hand tracking without a call. Dev only.
 */
import { showHands, watchHands } from '@realtime/hands'
import { setStream } from '@realtime/streams'

async function play(name: string, at: number, still: boolean): Promise<MediaStream> {
  const video = document.createElement('video')
  video.src = `/@fs/${__CLIPS__}/${name}.mp4`
  video.muted = video.loop = true
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 480
  const ctx = canvas.getContext('2d')!
  await new Promise((done, fail) => {
    video.onloadeddata = done
    video.onerror = fail
  })
  video.currentTime = at
  await new Promise((done) => (video.onseeked = done))
  if (!still) await video.play()
  const { videoWidth: w, videoHeight: h } = video
  const k = Math.min(640 / w, 480 / h)
  // A still frame is drawn again and again, so the tracker keeps answering.
  setInterval(() => {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 640, 480)
    ctx.drawImage(video, (640 - w * k) / 2, (480 - h * k) / 2, w * k, h * k)
  }, 50)
  return canvas.captureStream(20)
}

export async function startFakeStreams(animate: boolean): Promise<void> {
  const [camera, avatar] = await Promise.all([play('open-notepad', 1.4, !animate), play('volume-up', 1.2, !animate)])
  setStream('camera', camera)
  setStream('avatar', avatar)
  watchHands(camera, () => undefined)
}

declare const __CLIPS__: string
/** So a test can hold up a hand of its own. */
Object.assign(window, { showHands })
