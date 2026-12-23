import { useEffect, useRef, type RefObject } from 'react'
import type { Pit } from './pit'
import { world, type Anchor, type PitOptions } from './world'

/** Lets the hand live in an element. The options may change on every render. */
export function useAnchor<T extends HTMLElement>(options: Anchor): RefObject<T | null> {
  const ref = useRef<T>(null)
  const held = useRef<Anchor>({ ...options })
  useEffect(() => {
    const before = held.current.pose
    Object.assign(held.current, options)
    if (before !== options.pose) world.wake()
  })
  useEffect(() => world.anchor(ref.current!, held.current), [])
  return ref
}

/** Fills an element with balls. Anything inside it marked `data-solid` is something they land on. */
export function usePit<T extends HTMLElement>(options: PitOptions): [RefObject<T | null>, RefObject<Pit | null>] {
  const ref = useRef<T>(null)
  const pit = useRef<Pit | null>(null)
  useEffect(() => {
    const placed = world.pit(ref.current!, options)
    pit.current = placed.pit
    return placed.remove
  }, [])
  return [ref, pit]
}
