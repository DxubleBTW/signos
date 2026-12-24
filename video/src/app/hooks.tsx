import { useContext } from 'react'
import { Clock } from './clock'

/** Stands in for src/renderer/common/hooks.ts. */
export const calm = () => true
export const useNow = () => useContext(Clock).now
export const useAppState = () => null
export const useSettings = () => null
export const useAppearance = () => undefined
