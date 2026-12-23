import { describe, expect, it } from 'vitest'
import { cardShape, overlayBounds, pullBack } from './place'

const screen = { x: 0, y: 0, width: 1920, height: 1032 }

describe('where the bar goes', () => {
  it('starts at the bottom, in the middle', () => {
    expect(overlayBounds('normal', screen)).toEqual({ x: 650, y: 312, width: 620, height: 720 })
  })

  it('is wider with larger text, and never larger than the screen', () => {
    expect(overlayBounds('largest', screen).width).toBeGreaterThan(overlayBounds('normal', screen).width)
    const small = { x: 10, y: 20, width: 500, height: 400 }
    expect(overlayBounds('largest', small)).toEqual(small)
  })

  it('stays where the user put it when the text size changes', () => {
    const old = { x: 100, y: 312, width: 620, height: 720 }
    const now = overlayBounds('largest', screen, old)
    expect(now.x + now.width / 2).toBe(Math.max(old.x + old.width / 2, now.width / 2))
    expect(now.y + now.height).toBe(old.y + old.height)
  })

  it('comes back when it was dragged off the screen, so a question is never cut off', () => {
    expect(pullBack({ x: -80, y: 100, width: 620, height: 720 }, screen)).toEqual({ x: 0, y: 100, width: 620, height: 720 })
    expect(pullBack({ x: 1500, y: 900, width: 620, height: 720 }, screen)).toEqual({ x: 1300, y: 312, width: 620, height: 720 })
  })
})

describe('the part of the window that takes clicks', () => {
  const size = { width: 620, height: 720 }

  it('is the card and its shadow', () => {
    expect(cardShape(88, size)).toEqual({ x: 0, y: 720 - 88 - 48, width: 620, height: 136 })
  })

  it('is never empty or larger than the window', () => {
    expect(cardShape(5000, size)).toEqual({ x: 0, y: 0, width: 620, height: 720 })
    expect(cardShape(0, size).height).toBeGreaterThan(0)
  })
})
