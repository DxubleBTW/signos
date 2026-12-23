import { useSyncExternalStore } from 'react'

/** One switch for all motion on the page. It starts off for people whose system asks for less motion. */

const KEY = 'signos-motion'
const listeners = new Set<() => void>()
let on = true

const saved = (): string | null => {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

/** Reads the visitor's choice. Runs before the page is made interactive, so nothing moves first and stops later. */
export function startMotion(): void {
  const less = matchMedia('(prefers-reduced-motion: reduce)')
  const read = () => apply(saved() ? saved() === 'on' : !less.matches)
  read()
  less.addEventListener('change', read)
}

function apply(next: boolean): void {
  on = next
  document.documentElement.dataset.motion = next ? 'on' : 'off'
  for (const l of listeners) l()
}

export const motionOn = (): boolean => on

export function setMotion(next: boolean): void {
  try {
    localStorage.setItem(KEY, next ? 'on' : 'off')
  } catch {
    // Private windows may refuse. The choice then lasts until the page closes.
  }
  apply(next)
}

export function onMotion(cb: () => void): () => void {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

export const useMotion = (): boolean => useSyncExternalStore(onMotion, motionOn, () => true)
