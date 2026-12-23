import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { shareTags } from '../../src/entry-server'
import { FRESH, step } from '../../src/sim/session'
import { Commands, Demo } from '../../src/sections/Rest'

describe('the demo video section', () => {
  it('is not there without an address', () => expect(renderToStaticMarkup(<Demo url="" />)).toBe(''))
  it('links to a video on another site', () => expect(renderToStaticMarkup(<Demo url="https://example.com/v" />)).toContain('href="https://example.com/v"'))
  it('plays a video from this site with captions', () => {
    const html = renderToStaticMarkup(<Demo url="/media/demo.mp4" captions="/media/demo.vtt" />)
    expect(html).toContain('src="/media/demo.mp4"')
    expect(html).toContain('kind="captions"')
  })
})

it('a sentence in the list has a second line only when it says something new', () => {
  const html = renderToStaticMarkup(<Commands onSign={() => {}} />)
  const lines = [...html.matchAll(/line-said">(.*?)<\/span>(?:<span class="line-does">(.*?)<\/span>)?/g)].map((m) => [m[1], m[2]])
  expect(lines).toHaveLength(14)
  expect(lines).toContainEqual(['Paste', undefined])
  expect(lines).toContainEqual(['Open Notepad', undefined])
  expect(lines).toContainEqual(['Undo that', 'Undo the last action'])
})

it('"Stop the timer" makes a safe sentence wait', () => {
  const asked = step(FRESH, { type: 'sign', sentence: 'Open the calculator', atOnce: true })
  expect(asked.offer?.left).toBe(5)
  const held = step(asked, { type: 'hold' })
  expect(held.offer?.left).toBeNull()
  expect(step(held, { type: 'second' }).offer).toEqual(held.offer)
})

it('the share picture is 1200 x 630 and has its tags', () => {
  const png = readFileSync(resolve(import.meta.dirname, '../../public/share.png'))
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  expect(shareTags('A', 'B')).toMatch(/og:image" content="[^"]*\/share\.png"/)
})
