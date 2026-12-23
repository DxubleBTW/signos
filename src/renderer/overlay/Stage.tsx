import { useEffect, useRef, type ReactNode } from 'react'
import { bindVideo, type StreamName } from '@realtime/streams'
import type { AppState } from '@shared/state'
import { HandMark, type HandPose } from '../common/HandMark'
import { HandTrace } from '../common/HandTrace'
import { Burst, PictureEdge } from '../common/PictureEdge'
import type { Tip } from '../lib/coach'
import type { Mood } from '../lib/edge'
import type { OverlayView } from '../lib/viewModel'

function Video({ stream, name }: { stream: StreamName; name: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => (ref.current ? bindVideo(stream, ref.current) : undefined), [stream])
  return <video ref={ref} muted autoPlay playsInline aria-label={name} />
}

type Phase = AppState['phase']
const POSE: Partial<Record<Phase, HandPose>> = {
  connecting: 'drum',
  waiting: 'drum',
  finishing: 'drum',
  thinking: 'drum',
  running: 'drum',
  review: 'open',
  confirm: 'open',
  done: 'up',
  unclear: 'no',
  failed: 'no'
}
const MOOD: Partial<Record<Phase, Mood>> = { signing: 'sign', finishing: 'work', thinking: 'work', running: 'work', review: 'ask', confirm: 'ask', unclear: 'stop', failed: 'stop' }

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
  const words = view.words?.text.split(/\s+/).filter(Boolean).length ?? 0
  return (
    <section className="stage" aria-label="Picture" data-show={view.video} data-phase={view.phase}>
      {view.video === 'none' ? (
        <>
          <HandMark pose={POSE[view.phase] ?? (eager ? 'open' : 'rest')} />
          {children}
        </>
      ) : (
        <PictureEdge mood={MOOD[view.phase] ?? 'wait'} mirrored={view.mirrorCamera} beat={view.phase === 'done' ? 1000 : words} />
      )}
      {view.video === 'avatar' && (
        <div className="stage-avatar" data-main>
          <Video stream="avatar" name="Signing avatar" />
        </div>
      )}
      {view.video !== 'none' && (
        <figure className="stage-self" data-mirror={view.mirrorCamera} data-main={view.video === 'camera' ? true : undefined}>
          <Video stream="camera" name={name} />
          <HandTrace ink={view.phase === 'signing'} />
          <figcaption className="sr-only">{name}</figcaption>
        </figure>
      )}
      {view.phase === 'done' && view.video !== 'none' && <Burst />}
      {view.videoLabel && <p className="stage-label">{view.videoLabel}</p>}
      {tip && view.video === 'camera' && (
        <p key={tip.text} className="stage-tip">
          {tip.text}
        </p>
      )}
    </section>
  )
}
