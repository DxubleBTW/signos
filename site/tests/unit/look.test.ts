import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { calm, lineOf } from '../../src/desktop/Trace'
import traces from '../../src/data/traces.json'

const src = resolve(import.meta.dirname, '../../src')
const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.(css|tsx?)$/.test(f) && !/theme[\\/]signos\.|tokens\.css/.test(f))
const read = (f: string) => readFileSync(join(src, f), 'utf8')

const tokens = readFileSync(join(src, 'styles/tokens.css'), 'utf8')
const color = (name: string) => new RegExp(`--${name}: (#[0-9a-f]{6})`).exec(tokens)![1]!
const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (a: string, b: string) => {
  const [x, y] = [light(color(a)), light(color(b))].sort((p, q) => q - p)
  return (x! + 0.05) / (y! + 0.05)
}

describe('the look lives in tokens.css alone', () => {
  it.each(files)('%s holds no color, font or shadow of its own', (f) => {
    const text = read(f)
    expect(text.match(/#[0-9a-f]{3,8}\b(?=[;'",) ])|rgba?\(|hsla?\(|oklch\(/gi) ?? []).toEqual([])
    if (f.endsWith('.css')) for (const m of text.matchAll(/(font-family|box-shadow):\s*([^;]+);/g)) expect(m[2]).toMatch(/^(var\(--|inherit|none)/)
  })
  it.each([
    ['ink', 'ground', 4.5], ['ink-soft', 'ground', 4.5], ['ink-soft', 'ground-2', 4.5], ['ink-soft', 'bar', 4.5], ['on-blue', 'blue', 4.5], ['on-blue', 'blue-deep', 4.5],
    ['ink', 'quiet', 4.5], ['ink', 'blue-pale', 4.5], ['blue', 'blue-pale', 4.5], ['ink', 'sky-1', 4.5], ['ink', 'hill-1', 4.5], ['ink', 'hill-2', 4.5], ['line-control', 'panel', 3], ['trace', 'bar', 3], ['blue', 'ground', 3]
  ])('%s on %s has contrast of at least %s', (a, b, least) => expect(contrast(a, b)).toBeGreaterThanOrEqual(least))
})

describe('the orange line', () => {
  it('never jumps when the tracker swaps hands', () => {
    for (const { trace } of Object.values(traces)) {
      const c = calm(trace)
      for (let i = 1; i < c.length; i++) expect(Math.hypot(c[i]![0]! - c[i - 1]![0]!, c[i]![1]! - c[i - 1]![1]!)).toBeLessThanOrEqual(0.121)
    }
  })
  it('stays inside its box', () => {
    const numbers = lineOf(calm(traces['close-notepad'].trace)).match(/[\d.]+/g)!.map(Number)
    numbers.forEach((n, i) => expect(n).toBeLessThanOrEqual(i % 2 ? 40 : 70))
  })
})
