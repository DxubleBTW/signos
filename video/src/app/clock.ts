import { createContext } from 'react'

/** What the app would take from the clock and the camera. The film gives it instead. */
export interface BarClock {
  /** Milliseconds, on the same scale as `autoRunAt`. */
  now: number
  /** How far a thumb has filled the Yes button, 0 to 1. */
  held: number
  /** The path of the hand so far, from 0 to 1 across the picture. */
  path: readonly (readonly number[])[]
}
export const Clock = createContext<BarClock>({ now: 0, held: 0, path: [] })
