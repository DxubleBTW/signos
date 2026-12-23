import { describe, expect, it } from 'vitest'
import { LOOKS } from '@shared/looks'
import { contrast, lookVars } from './look'

describe('color themes', () => {
  it('has 20 with different names', () => {
    expect(LOOKS).toHaveLength(20)
    expect(new Set(LOOKS.map((l) => l.id)).size).toBe(20)
    expect(new Set(LOOKS.map((l) => l.name)).size).toBe(20)
  })

  it('measures contrast like WCAG does', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2)
  })

  it('starts with our own light theme, with the blue that was picked', () => {
    expect(LOOKS[0].id).toBe('light')
    expect(lookVars(LOOKS[0])).toMatchObject({ '--dark': '0', '--card': '#ffffff', '--main': '#1557e0', '--on-main': '#ffffff' })
  })

  it.each(LOOKS.map((l) => [l.name, l] as const))('%s is readable everywhere', (_, look) => {
    const v = lookVars(look)
    // Text sits on the window, on cards, and on gray buttons with and without the mouse over them.
    for (const g of [v['--bg'], v['--card'], v['--raised'], v['--raised-hover']]) {
      expect(contrast(v['--fg'], g), `text on ${g}`).toBeGreaterThanOrEqual(5)
      for (const name of ['--gray', '--words', '--danger'] as const) expect(contrast(v[name], g), `${name} on ${g}`).toBeGreaterThanOrEqual(4.5)
    }
    for (const g of [v['--bg'], v['--card']]) for (const name of ['--line', '--main', '--trace'] as const) expect(contrast(v[name], g), `${name} on ${g}`).toBeGreaterThanOrEqual(3)
    // The word on Yes and No, also while the button fills up.
    for (const g of [v['--main'], v['--main-hover'], v['--main-fill']]) expect(contrast(v['--on-main'], g), `Yes on ${g}`).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--fg'], v['--no-fill'])).toBeGreaterThanOrEqual(4.5)
    // The fill can be seen moving over the button.
    expect(contrast(v['--main'], v['--main-fill'])).toBeGreaterThanOrEqual(1.5)
  })
})
