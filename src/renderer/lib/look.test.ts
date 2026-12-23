import { describe, expect, it } from 'vitest'
import { LOOKS } from '@shared/looks'
import { contrast, lookVars, mix } from './look'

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

  it.each(LOOKS.map((l) => [l.name, l] as const))('%s is readable everywhere', (_, look) => {
    const v = lookVars(look)
    const over = v['--dark'] === '1' ? '#000000' : '#ffffff'
    const grounds = [v['--ground-top'], v['--ground-low']].flatMap((g) => [g, mix(g, over, 0.2), mix(g, over, 0.5)])
    for (const g of grounds) {
      expect(contrast(v['--fg'], g)).toBeGreaterThanOrEqual(5)
      for (const name of ['--gray', '--words', '--danger'] as const) expect(contrast(v[name], g), `${name} on ${g}`).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v['--line'], g), `line on ${g}`).toBeGreaterThanOrEqual(3)
    }
    for (const name of ['sun', 'berry', 'milk'] as const) {
      expect(contrast(v['--ink'], v[`--${name}-top`])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(v['--ink'], v[`--${name}-low`])).toBeGreaterThanOrEqual(4.5)
    }
    for (const end of ['--milk-top', '--milk-low'] as const) expect(contrast('#9b1230', v[end])).toBeGreaterThanOrEqual(4.5)
    // The drawn hand can be told from the ground and from the pointer on it.
    expect(contrast(v['--hand-low'], v['--ground-low'])).toBeGreaterThanOrEqual(3)
    expect(contrast(v['--pointer'], v['--hand-low'])).toBeGreaterThanOrEqual(3)
  })
})
