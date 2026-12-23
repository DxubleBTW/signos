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

export function lookVars(look: Look) {
  const dark = light(look.back) < 0.2
  const [far, near] = dark ? ['#ffffff', '#000000'] : ['#000000', '#ffffff']
  const top = look.back
  const low = mix(look.back, look.second, look.id === 'jelly' ? 0.26 : dark ? 0.12 : 0.2)
  // Slabs and wells move the ground a little toward black, or toward white in light themes.
  const on = [top, low].flatMap((g) => [g, mix(g, near, 0.2), mix(g, near, 0.5)])
  const fg = readable(look.text, far, on, 5.2)
  const ink = dark ? mix(look.back, '#000000', 0.45) : mix(fg, '#000000', 0.5)
  const fade = (color: string): [string, string] => {
    const low = readable(color, '#ffffff', [ink], 5.5)
    return [mix(low, '#ffffff', 0.55), low]
  }
  const [sun, berry] = [fade(look.main), fade(look.second)]
  const milk = [mix(look.main, '#ffffff', 0.97), mix(look.main, '#ffffff', 0.8)]
  const strong = deepen(look.second, low, 3.4)
  const hand = dark ? [milk[0]!, mix(look.main, '#ffffff', 0.62)] : [mix(strong, '#ffffff', 0.18), strong]
  return {
    '--dark': dark ? '1' : '0',
    '--ground-top': top,
    '--ground-low': low,
    '--bg': mix(top, low, 0.5),
    '--fg': fg,
    '--gray': readable(mix(fg, low, 0.35), fg, on, 4.6),
    '--words': dark ? readable(look.main, fg, on, 4.6) : deepen(look.second, low, 5),
    '--danger': readable(dark ? '#ff8a80' : '#b00020', fg, on, 4.6),
    '--line': readable(mix(fg, low, 0.6), fg, on, 3.1),
    '--well': dark ? 'rgb(0 0 0 / 0.26)' : 'rgb(255 255 255 / 0.6)',
    '--slab': dark ? 'rgb(0 0 0 / 0.16)' : 'rgb(255 255 255 / 0.45)',
    '--lift': dark ? 'rgb(0 0 0 / 0.42)' : `${mix(fg, look.second, 0.4)}55`,
    '--ink': ink,
    '--sun-top': sun[0],
    '--sun-low': sun[1],
    '--berry-top': berry[0],
    '--berry-low': berry[1],
    '--milk-top': milk[0]!,
    '--milk-low': milk[1]!,
    '--hand-top': hand[0]!,
    '--hand-low': hand[1]!,
    '--pointer': dark ? deepen(look.second, hand[1]!, 3.4) : '#ffffff'
  }
}

export type LookVars = ReturnType<typeof lookVars>
