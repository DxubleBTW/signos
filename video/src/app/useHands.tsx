import { useContext } from 'react'
import { Clock } from './clock'

/** Stands in for src/renderer/common/useHands.ts. */
export const useCoach = () => null
export function useThumb() {
  const { held } = useContext(Clock)
  return { answer: held > 0 ? ('up' as const) : null, progress: held, done: false }
}
