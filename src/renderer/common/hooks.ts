import { useEffect, useRef, useState } from 'react'
import type { AppState } from '@shared/state'
import { LOOKS } from '@shared/looks'
import type { Settings } from '@shared/settings'
import { lookVars } from '../lib/look'

/** The user asked Windows for less motion. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The latest AppState from the main process. Null until the first answer. */
export function useAppState(): AppState | null {
  const [state, setState] = useState<AppState | null>(null)
  useEffect(() => {
    let alive = true
    const stop = window.signos.onState((s) => {
      if (alive) setState(s)
    })
    void window.signos.getState().then((s) => {
      // onState may already have sent a newer state.
      if (alive) setState((prev) => prev ?? s)
    })
    return () => {
      alive = false
      stop()
    }
  }, [])
  return state
}

export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null)
  useEffect(() => {
    let alive = true
    const stop = window.signos.onSettings((s) => {
      if (alive) setSettings(s)
    })
    void window.signos.getSettings().then((s) => {
      if (alive) setSettings((prev) => prev ?? s)
    })
    return () => {
      alive = false
      stop()
    }
  }, [])
  return settings
}

/** Puts the theme's colors and the text size on <html>, where the CSS reads them. */
export function useAppearance(settings: Settings | null): void {
  useEffect(() => {
    if (!settings) return
    const root = document.documentElement
    const vars = lookVars(LOOKS.find((l) => l.id === settings.theme) ?? LOOKS[0])
    for (const [name, value] of Object.entries(vars)) root.style.setProperty(name, value)
    root.style.colorScheme = vars['--dark'] === '1' ? 'dark' : 'light'
    root.dataset.textSize = settings.textSize
  }, [settings?.theme, settings?.textSize])
}

/** The time, updated a few times a second while `active`. */
export function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(id)
  }, [active])
  return now
}

/** Remembers the previous value of something across renders. */
export function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T | undefined>(undefined)
  useEffect(() => {
    ref.current = value
  }, [value])
  return ref.current
}
