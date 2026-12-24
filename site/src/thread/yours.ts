import { useSyncExternalStore } from 'react'
import type { Point } from './shape'

/** The line the visitor drew on the first screen. It comes back at the end of the page. It is not saved anywhere. */
let line: Point[] | null = null
const listeners = new Set<() => void>()

export const yours = (): Point[] | null => line
export function keep(next: Point[]): void {
  // The loop at the end is enough.
  line = next.slice(-140)
  for (const l of listeners) l()
}
export const useYours = (): Point[] | null =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => void listeners.delete(cb)
    },
    yours,
    () => null
  )

/** A loop by a calm hand, for a page where nobody has drawn yet. */
export const LOOP: Point[] = Array.from({ length: 70 }, (_, i) => {
  const a = -2.3 + (i / 69) * Math.PI * 2.24
  const r = 1 + 0.05 * Math.sin(a * 3 + 1) + (i / 69) * 0.09
  return { x: Math.cos(a) * r, y: Math.sin(a) * r }
})
