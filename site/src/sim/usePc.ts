import { useEffect, useReducer, useRef, type RefObject } from 'react'
import { motionOn } from '../motion'
import { useSeen } from '../seen'
import { FRESH, heardOf, reading, step, wordsOf, type Event, type Session } from './session'

/** The pretend computer. It reads sentences with the app's own rules. */

export interface Pc {
  s: Session
  send: (e: Event) => void
  /** `heard` is the wrong reading, for a sentence that SignOS knows by its movement. */
  sign: (sentence: string, heard?: string) => void
  answer: (yes: boolean) => void
  box: RefObject<HTMLDivElement | null>
}

export function usePc(): Pc {
  const [s, send] = useReducer(step, FRESH)
  const box = useRef<HTMLDivElement>(null)
  const seen = useSeen(box, 0.25)

  const busy = reading(s) && seen
  useEffect(() => {
    if (!busy) return
    const t = setInterval(() => send({ type: 'word' }), 260)
    return () => clearInterval(t)
  }, [busy, s.sentence])

  // Nothing runs by itself while the desktop is out of sight.
  const counting = seen && s.offer !== null && s.offer.left !== null
  useEffect(() => {
    if (!counting) return
    const t = setInterval(() => send({ type: 'second' }), 1000)
    return () => clearInterval(t)
  }, [counting])

  return {
    s,
    send,
    box,
    sign: (sentence, heard) => send({ type: 'sign', sentence, heard, atOnce: !motionOn() }),
    // The button that was pressed goes away, so the focus moves to the desktop instead of getting lost.
    answer: (yes) => {
      if (box.current?.contains(document.activeElement)) box.current.focus({ preventScroll: true })
      send({ type: 'answer', yes })
    }
  }
}
