import type { Look } from '@shared/looks'

/** Works out every color of the app from the few in a theme, and moves the ones that would be hard to read until they are not. */

const parts = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

export function mix(a: string, b: string, t: number): string {
  const [x, y] = [parts(a), parts(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`
}

const light = (hex: string) => {
  const [r, g, b] = parts(hex).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

/** The WCAG contrast ratio, from 1 to 21. */
export function contrast(a: string, b: string): number {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

/** The first step from `color` toward `end` that stands out enough from all of `on`. */
function readable(color: string, end: string, on: readonly string[], least: number): string {
  for (let t = 0; t < 1; t += 0.04) {
    const c = mix(color, end, t)
    if (on.every((o) => contrast(c, o) >= least)) return c
  }
  return end
}

/** The same color, darker, until it stands out from `on`. It keeps its hue, so pink turns to raspberry and not to brown. */
function deepen(color: string, on: string, least: number): string {
  const rgb = parts(color).map((v) => v / 255)
  const [max, min] = [Math.max(...rgb), Math.min(...rgb)]
  const [middle, spread] = [(max + min) / 2, max - min]
  if (!spread) return readable(color, '#000000', [on], least)
  const pure = rgb.map((v) => (v - middle) / (spread / 2))
  const full = Math.max(0.6, Math.min(0.85, spread / (1 - Math.abs(2 * middle - 1))))
  for (let l = Math.min(middle, 0.62); l > 0.05; l -= 0.02) {
    const c = `#${pure.map((v) => Math.round((l + (v * full * (1 - Math.abs(2 * l - 1))) / 2) * 255).toString(16).padStart(2, '0')).join('')}`
    if (contrast(c, on) >= least) return c
  }
  return '#000000'
}

const deepenIfNeeded = (color: string, on: readonly string[], least: number) => (on.every((o) => contrast(color, o) >= least) ? color : on.reduce((c, o) => (contrast(c, o) >= least ? c : deepen(c, o, least)), color))

export function lookVars(look: Look) {
  const dark = light(look.back) < 0.2
  const far = dark ? '#ffffff' : '#000000'
  // Cards have the theme's own background. The window behind them is a little darker.
  const card = look.back
  const bg = dark ? mix(card, '#000000', 0.22) : mix(card, '#1c2b4a', 0.045)
  const raised = mix(card, look.text, dark ? 0.1 : 0.07)
  const raisedHover = mix(card, look.text, dark ? 0.17 : 0.13)
  const on = [bg, card, raised, raisedHover]
  const fg = readable(look.text, far, on, 5.2)

  // The main button keeps its hue. The word on it is white where that can be read, or else near black.
  const shown = dark ? readable(look.main, '#ffffff', [bg, card], 3.1) : deepenIfNeeded(look.main, [bg, card], 3.1)
  const ink = mix(dark ? card : fg, '#000000', 0.88)
  const onMain = contrast('#ffffff', shown) >= 4.5 ? '#ffffff' : ink
  const main = readable(shown, onMain === ink ? '#ffffff' : '#000000', [onMain], 4.6)
  // The fill moves away from the word's color. A button that is already almost white goes the other way.
  const away = onMain === ink ? '#ffffff' : '#000000'
  const steps = [0.2, 0.3, 0.4, 0.5, 0.6]
  const fill = [...steps.map((t) => mix(main, away, t)), ...steps.map((t) => mix(main, onMain, t))].find((c) => contrast(c, main) >= 1.5 && contrast(c, onMain) >= 4.6) ?? away

  return {
    '--dark': dark ? '1' : '0',
    '--bg': bg,
    '--card': card,
    '--raised': raised,
    '--raised-hover': raisedHover,
    '--fg': fg,
    '--gray': readable(mix(fg, card, 0.35), fg, on, 4.6),
    '--words': readable(look.main, far, on, 4.6),
    '--danger': readable(dark ? '#ff8a80' : '#b00020', far, on, 4.6),
    /** Around fields. --hair is for lines that only tidy up. */
    '--line': readable(mix(fg, card, 0.6), fg, [bg, card], 3.1),
    '--hair': mix(card, fg, dark ? 0.2 : 0.12),
    '--main': main,
    '--main-hover': mix(main, away, 0.12),
    '--main-fill': fill,
    '--on-main': onMain,
    '--no-fill': [0.26, 0.22, 0.18, 0.14, 0.1].map((t) => mix(card, fg, t)).find((c) => contrast(fg, c) >= 4.6) ?? card,
    /** The line that follows the hands. */
    '--trace': dark ? readable(look.second, '#ffffff', [bg, card], 3.1) : deepenIfNeeded(look.second, [bg, card], 3.1)
  }
}

export type LookVars = ReturnType<typeof lookVars>
