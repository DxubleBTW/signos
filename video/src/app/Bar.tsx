import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { LOOKS } from '@shared/looks'
import { defaultSettings } from '@shared/settings'
import { initialState, type AppState } from '@shared/state'
import base from '../../../src/renderer/common/base.css?raw'
import overlay from '../../../src/renderer/overlay/overlay.css?raw'
import { lookVars } from '../../../src/renderer/lib/look'
import { OverlayScreen } from '../../../src/renderer/overlay/Overlay'
import { arrive, clamp } from '../ease'
import { Clock, type BarClock } from './clock'

/**
 * The bar of the SignOS app: the same component and the same styles, inside a shadow root so that they stay off the film.
 * The browser's own animations are off. The film moves things instead, so each frame can be drawn alone.
 */
const CSS = `${base}\n${overlay}`.replaceAll(':root', ':host').replace(/html,\s*body\s*\{[^}]*\}/, '').replace(/(^|\n)body\s*\{/, '$1.page {')
const STILL = `
  *, *::before, *::after { animation: none !important; transition: none !important; }
  .page { width: 620px; }
  #root { height: auto !important; }
  .card { max-height: none !important; }
  .sheet { overflow: visible !important; }
`
const vars = lookVars(LOOKS[0]) as unknown as CSSProperties
const settings = { ...defaultSettings, avatarOn: false }

// The bar tells the app what was pressed. Nothing is pressed here.
if (typeof window !== 'undefined') (window as unknown as { signos: unknown }).signos = new Proxy({}, { get: () => () => Promise.resolve({ ok: true, message: '' }) })

export interface BarProps extends Partial<BarClock> {
  state: Partial<AppState>
  /** What it showed before, and the seconds since then. The card grows from one to the other. */
  before?: Partial<AppState>
  since: number
  /** Seconds since each word came. */
  words?: number[]
  /** How far the timer has filled the button. */
  fill?: number
}

export function Bar({ state, before, since, words, fill = 0, now = 0, held = 0, path = [] }: BarProps) {
  const host = useRef<HTMLDivElement>(null)
  const [root, setRoot] = useState<ShadowRoot | null>(null)
  useLayoutEffect(() => setRoot(host.current!.shadowRoot ?? host.current!.attachShadow({ mode: 'open' })), [])
  const full = (s: Partial<AppState>): AppState => ({ ...initialState, listening: true, ...s })
  const clock = useMemo(() => ({ now, held, path }), [now, held, path])

  useLayoutEffect(() => {
    if (!root) return
    const page = root.querySelector('#root')!
    const [card, old] = [page.querySelector<HTMLElement>('.card')!, root.querySelector<HTMLElement>('#old .card')]
    const t = arrive(since, 0, 0.42)
    const more = old ? (card.offsetHeight - old.offsetHeight) * (1 - t) : 0
    card.querySelector<HTMLElement>('.card-back')!.style.top = `${more}px`
    for (const el of page.querySelectorAll<HTMLElement>('.sheet > *, .answers, .bar')) {
      el.style.opacity = String(old ? clamp((since - 0.05) / 0.16) : 1)
      el.style.translate = old ? `0 ${(1 - arrive(since, 0.05, 0.4)) * 14}px` : ''
    }
    page.querySelectorAll<HTMLElement>('.reading .word').forEach((el, i) => {
      const s = words?.[i] ?? 9
      el.style.opacity = String(clamp(s / 0.14))
      el.style.translate = `0 ${(1 - arrive(s, 0, 0.32)) * 12}px`
    })
    const bar = page.querySelector<HTMLElement>('.answer-yes .answer-fill')
    if (bar && !held) bar.style.transform = `scaleX(${fill})`
  })

  return (
    <div ref={host} style={vars}>
      {root &&
        createPortal(
          <>
            <style>{CSS + STILL}</style>
            <div className="page">
              <div id="root">
                <Clock.Provider value={clock}>
                  <OverlayScreen state={full(state)} settings={settings} />
                </Clock.Provider>
              </div>
              {before && since < 0.6 && (
                <div id="old" style={{ position: 'absolute', visibility: 'hidden', inset: '0 0 auto', padding: 24 }}>
                  <OverlayScreen state={full(before)} settings={settings} />
                </div>
              )}
            </div>
          </>,
          root
        )}
    </div>
  )
}
