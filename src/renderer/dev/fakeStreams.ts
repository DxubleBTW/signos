/**
 * Drawn stand-ins for the camera and the avatar, so the gallery shows real <video> elements
 * fed through bindVideo. Dev only.
 */
import { setStream } from '@realtime/streams'

function drawPerson(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, tone: string, shirt: string, wave: boolean) {
  ctx.fillStyle = '#d9dee2'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#c4cbd0'
  ctx.fillRect(0, h * 0.72, w, h * 0.28)

  const cx = w / 2
  // Body
  ctx.fillStyle = shirt
  ctx.beginPath()
  ctx.ellipse(cx, h * 0.98, w * 0.2, h * 0.36, 0, Math.PI, 2 * Math.PI)
  ctx.fill()
  // Head
  ctx.fillStyle = tone
  ctx.beginPath()
  ctx.ellipse(cx, h * 0.36, w * 0.075, h * 0.15, 0, 0, 2 * Math.PI)
  ctx.fill()
  // Hands. The right hand moves a little, so it is clear the picture is live.
  const lift = wave ? Math.sin(t / 300) * h * 0.05 : 0
  ctx.beginPath()
  ctx.ellipse(cx - w * 0.17, h * 0.6, w * 0.035, h * 0.07, -0.3, 0, 2 * Math.PI)
  ctx.ellipse(cx + w * 0.16, h * 0.5 + lift, w * 0.035, h * 0.07, 0.3, 0, 2 * Math.PI)
  ctx.fill()
}

function canvasStream(tone: string, shirt: string, wave: boolean): MediaStream {
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 360
  const ctx = canvas.getContext('2d')!
  const tick = () => {
    drawPerson(ctx, canvas.width, canvas.height, performance.now(), tone, shirt, wave)
  }
  tick()
  window.setInterval(tick, 100)
  return canvas.captureStream(10)
}

export function startFakeStreams(animate: boolean): void {
  setStream('camera', canvasStream('#a8795a', '#3d5a6c', animate))
  setStream('avatar', canvasStream('#e0b896', '#6b4c7a', animate))
}
