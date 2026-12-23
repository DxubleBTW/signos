import { useEffect, useRef } from 'react'
import { bindVideo, type StreamName } from '@realtime/streams'
import { HandTrace } from '../common/HandTrace'
import { Icon } from '../common/Icon'

export function Video({ stream, name }: { stream: StreamName; name: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => (ref.current ? bindVideo(stream, ref.current) : undefined), [stream])
  return <video ref={ref} muted autoPlay playsInline aria-label={name} />
}

interface Props {
  size: 'bar' | 'big' | 'corner'
  clip: boolean
  mirrored: boolean
  /** Sits on the picture while a test clip plays. */
  label: string | null
  /** A sentence is being read. */
  reading: boolean
}

/** What SignOS sees: the camera or a test clip, with the hands it follows drawn on it. A click makes it larger or smaller. */
export function Picture({ size, clip, mirrored, label, reading }: Props) {
  const name = clip ? 'Test video' : 'Your camera'
  return (
    <figure className="picture" data-size={size} data-mirror={mirrored} data-clip={clip} data-reading={reading}>
      <Video stream="camera" name={name} />
      <HandTrace ink={reading} />
      {label && <figcaption className="picture-label">{label}</figcaption>}
      {size !== 'corner' && !clip && (
        <button type="button" className="picture-size" title={size === 'big' ? 'Smaller picture' : 'Larger picture'} onClick={() => void window.signos.updateSettings({ bigPicture: size !== 'big' })}>
          <Icon name={size === 'big' ? 'smaller' : 'larger'} />
          <span className="sr-only">{size === 'big' ? 'Smaller picture' : 'Larger picture'}</span>
        </button>
      )}
    </figure>
  )
}
