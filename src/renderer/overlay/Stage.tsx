import { useEffect, useRef, type ReactNode } from 'react'
import { bindVideo, type StreamName } from '@realtime/streams'
import type { AppState } from '@shared/state'
import { HandMark, type HandPose } from '../common/HandMark'
import { HandTrace } from '../common/HandTrace'
import type { Tip } from '../lib/coach'
import type { OverlayView } from '../lib/viewModel'

function Video({ stream, name }: { stream: StreamName; name: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => (ref.current ? bindVideo(stream, ref.current) : undefined), [stream])
  return <video ref={ref} muted autoPlay playsInline aria-label={name} />
}

const POSE: Partial<Record<AppState['phase'], HandPose>> = { connecting: 'drum', waiting: 'drum', done: 'up', running: 'open', review: 'open', confirm: 'open' }

interface Props {
  view: OverlayView
  clip: boolean
  /** The user is pointing at the button that starts listening. */
  eager: boolean
  tip: Tip | null
  /** What is going on, next to the drawn hand. */
  children: ReactNode
}

/** The picture at the top. The drawn hand, then the camera, then the avatar with the camera in the corner. */
export function Stage({ view, clip, eager, tip, children }: Props) {
  const name = clip ? 'Test video' : 'Your camera'
  return (
    <section className="stage" aria-label="Picture" data-show={view.video}>
      {view.video === 'none' && (
        <>
          <HandMark pose={POSE[view.phase] ?? (eager ? 'open' : 'rest')} />
          {children}
        </>
      )}
      {view.video === 'avatar' && (
        <div className="stage-avatar">
          <Video stream="avatar" name="Signing avatar" />
        </div>
      )}
      {view.video !== 'none' && (
        <figure className="stage-self" data-mirror={view.mirrorCamera}>
          <Video stream="camera" name={name} />
          <HandTrace ink={view.phase === 'signing'} />
          <figcaption className="sr-only">{name}</figcaption>
        </figure>
      )}
      {view.videoLabel && <p className="stage-label">{view.videoLabel}</p>}
      {tip && view.video === 'camera' && <p className="stage-tip">{tip.text}</p>}
    </section>
  )
}
