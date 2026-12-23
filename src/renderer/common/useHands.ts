import { useEffect, useRef, useState } from 'react'
import { onHands, square } from '@realtime/hands'
import { createHold, thumb, type Held } from '@realtime/thumb'
import { createCoach, type Tip } from '../lib/coach'

/** Tells the user when their hands leave the picture. Only changes when the advice changes. */
export function useCoach(on: boolean, mirrored: boolean): Tip | null {
  const [tip, setTip] = useState<Tip | null>(null)
  useEffect(() => {
    setTip(null)
    if (!on) return
    const coach = createCoach(mirrored)
    return onHands((frame) => {
      const next = coach(frame, performance.now())
      setTip((old) => (old?.text === next?.text ? old : next))
    })
  }, [on, mirrored])
  return tip
}

const NOTHING: Held = { answer: null, progress: 0, done: false }

/** A thumb held up or down for a second. Each offer starts the count again, so an old thumb cannot answer a new question. */
export function useThumb(on: boolean, offerId: number, onAnswer: (answer: 'up' | 'down', offerId: number) => void): Held {
  const [held, setHeld] = useState(NOTHING)
  const answer = useRef(onAnswer)
  answer.current = onAnswer
  useEffect(() => {
    setHeld(NOTHING)
    if (!on) return
    const hold = createHold()
    return onHands(({ hands }) => {
      const seen = hands.map((hand) => thumb(square(hand))).filter((a) => a !== null)
      // Two thumbs that disagree answer nothing.
      const now = hold(seen.every((a) => a === seen[0]) ? (seen[0] ?? null) : null, performance.now())
      setHeld((old) => (old.answer === now.answer && old.progress === now.progress ? old : now))
      if (now.done) answer.current(now.answer!, offerId)
    })
  }, [on, offerId])
  return held
}
