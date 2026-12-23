import type { Answer } from '@realtime/thumb'
import { useEffect, useRef, useState } from 'react'

/** The visitor's own camera, with the app's hand tracker and its thumb rule. All of it runs in this browser. */

export type CameraState = 'off' | 'loading' | 'on' | 'refused' | 'failed'
export interface Camera {
  state: CameraState
  stream: MediaStream | null
  /** The last second of one fingertip, newest last. */
  trail: number[][]
  /** The thumb being held now, and how far, from 0 to 1. */
  thumb: { answer: Answer | null; progress: number }
  start: () => void
  stop: () => void
}

export function useCamera(onAnswer: (yes: boolean) => void): Camera {
  const [state, setState] = useState<CameraState>('off')
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [seen, setSeen] = useState<{ trail: number[][]; thumb: Camera['thumb'] }>({ trail: [], thumb: { answer: null, progress: 0 } })
  const end = useRef<(() => void) | null>(null)
  const tell = useRef(onAnswer)
  tell.current = onAnswer

  const stop = () => {
    end.current?.()
    end.current = null
    setStream(null)
    setSeen({ trail: [], thumb: { answer: null, progress: 0 } })
    setState('off')
  }

  const start = async () => {
    let open = true
    let media: MediaStream | null = null
    end.current = () => {
      open = false
      media?.getTracks().forEach((t) => t.stop())
    }
    setState('loading')
    try {
      media = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false })
    } catch {
      if (open) setState('refused')
      return
    }
    if (!open) return media.getTracks().forEach((t) => t.stop())
    try {
      // Loaded only now: the tracker and its model are about 22 MB.
      const [{ loadHands, watchHands, square }, { createHold, thumb }] = await Promise.all([import('@realtime/hands'), import('@realtime/thumb')])
      await loadHands()
      if (!open) return
      const hold = createHold()
      const trail: number[][] = []
      const unwatch = watchHands(media, ({ hands }) => {
        const tip = hands[0]?.[8]
        if (tip) trail.push([1 - tip.x, tip.y])
        if (trail.length > 22 || (!tip && trail.length)) trail.shift()
        const answer = hands.map((h) => thumb(square(h))).find(Boolean) ?? null
        const held = hold(answer, performance.now())
        setSeen({ trail: [...trail], thumb: { answer: held.answer, progress: held.progress } })
        if (held.done) tell.current(held.answer === 'up')
      })
      const closeCamera = end.current!
      end.current = () => {
        unwatch()
        closeCamera()
      }
      setStream(media)
      setState('on')
    } catch {
      end.current?.()
      end.current = null
      setState('failed')
    }
  }

  useEffect(() => () => end.current?.(), [])
  return { state, stream, ...seen, start: () => void start(), stop }
}
