import { useEffect, useRef, type RefObject } from 'react'
import type { Clip as ClipInfo } from '../data/clips'
import { Icon } from '../Icon'
import { useMotion } from '../motion'

/** A synthetic test clip in a small tile. Every place that shows one also shows the words "synthetic test clip". */
export function Clip({ clip, playing, video }: { clip: ClipInfo | null; playing: boolean; video?: RefObject<HTMLVideoElement | null> }) {
  const own = useRef<HTMLVideoElement>(null)
  const ref = video ?? own
  const moves = useMotion() && playing
  const id = clip?.id
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (moves) {
      v.currentTime = 0
      void v.play().catch(() => undefined)
    } else {
      v.pause()
      // A still picture from the middle of the sentence.
      v.currentTime = (clip?.length ?? 2) * 0.45
    }
  }, [moves, id])
  if (!clip || !__HAS_CLIPS__)
    return (
      <span className="clip clip-none">
        <Icon name="hand-waving" size={28} />
      </span>
    )
  return (
    <span className="clip">
      <video key={id} ref={ref} src={`/media/${id}.mp4`} muted loop playsInline preload="metadata" tabIndex={-1} aria-hidden="true" />
    </span>
  )
}
