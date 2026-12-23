import { useEffect, useRef } from 'react'
import { bindVideo, type StreamName } from '@realtime/streams'
import type { VideoLayout } from '../lib/viewModel'

interface TileProps {
  stream: StreamName
  name: string
  placeholder: string
  mirror: boolean
  size: 'large' | 'small'
  label: string | null
}

function VideoTile({ stream, name, placeholder, mirror, size, label }: TileProps) {
  const ref = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    return bindVideo(stream, el)
  }, [stream])

  return (
    <figure className={`tile tile-${size} tile-${stream}`}>
      {/* Sits under the video and shows until the first frame arrives. */}
      <span className="tile-placeholder" aria-hidden="true">
        {placeholder}
      </span>
      <video ref={ref} className={mirror ? 'mirror' : undefined} muted autoPlay playsInline aria-label={name} />
      {label && <span className="tile-label">{label}</span>}
      <figcaption className="sr-only">{label ? `${name}. ${label}.` : name}</figcaption>
    </figure>
  )
}

interface Props {
  layout: VideoLayout
  mirrorCamera: boolean
  /** "Synthetic test clip" or "Video file, not the camera". Must always be shown when set. */
  inputLabel: string | null
  usingClip: boolean
}

export function VideoArea({ layout, mirrorCamera, inputLabel, usingClip }: Props) {
  if (layout === 'none') return null
  const inputName = usingClip ? 'Test video' : 'Your camera'
  const input = (size: 'large' | 'small') => (
    <VideoTile
      key="camera"
      stream="camera"
      name={inputName}
      placeholder={usingClip ? 'Video is loading' : 'Camera is starting'}
      mirror={mirrorCamera}
      size={size}
      label={inputLabel}
    />
  )

  return (
    <div className="video" data-layout={layout}>
      {layout === 'avatar' && (
        <VideoTile
          key="avatar"
          stream="avatar"
          name="Signing avatar"
          placeholder="Avatar is starting"
          mirror={false}
          size="large"
          label={null}
        />
      )}
      {input(layout === 'camera' ? 'large' : 'small')}
    </div>
  )
}
