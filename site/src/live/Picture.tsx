import { useEffect, useRef } from 'react'
import { bindVideo } from '@realtime/streams'
import type { AppState } from '@shared/state'
import { clamp } from '../thread/frame'
import { color, drawLine, sharpen, TIP } from '../thread/hand'
import { trace, type Point } from '../thread/shape'

/** What goes to Sign-Speak, with the orange line over the fingertip. The line is worked out in this browser. */
export function Picture({ app }: { app: AppState }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const mirror = app.source === 'camera'
  useEffect(() => bindVideo('camera', video.current!), [])
  useEffect(() => {
    let open = true
    let off = (): void => undefined
    let line: Point[] = []
    void import('@realtime/hands').then(({ onHands }) => {
      if (!open) return
      off = onHands(({ hands }) => {
        const paper = canvas.current
        if (!paper) return
        const { w, h } = sharpen(paper)
        const ctx = paper.getContext('2d')!
        const at = (p: Point): Point => ({ x: (mirror ? 1 - p.x : p.x) * w, y: p.y * h })
        const tip = hands[0]?.[TIP]
        if (tip) line.push(at(tip))
        line = line.slice(tip ? -26 : 2)
        ctx.clearRect(0, 0, w, h)
        drawLine(ctx, () => (ctx.beginPath(), trace(ctx, line)), clamp(w * 0.014, 4, 8), color('trace'), color('ground'))
        ctx.fillStyle = color('trace')
        for (const p of hands.flat().map(at)) {
          ctx.beginPath()
          ctx.arc(p.x, p.y, 3, 0, 7)
          ctx.fill()
        }
      })
    })
    return () => {
      open = false
      off()
    }
  }, [mirror])
  return (
    <div className="picture" data-mirror={mirror || undefined}>
      <video ref={video} muted playsInline tabIndex={-1} aria-label={mirror ? 'Your camera' : 'Synthetic avatar clip'} />
      <canvas ref={canvas} className="fill" aria-hidden="true" />
      {!mirror && <span className="picture-label">Synthetic avatar clip</span>}
    </div>
  )
}

/** The avatar that signs the question. It comes from the call. */
export function Avatar() {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => bindVideo('avatar', video.current!), [])
  return (
    <span className="clip clip-avatar">
      <video ref={video} muted playsInline tabIndex={-1} aria-label="Synthetic avatar that signs the question" />
      <span className="clip-name">Synthetic avatar</span>
    </span>
  )
}
