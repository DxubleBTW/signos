import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { READINGS, RESULTS, RIGHT } from '../../src/data/results'
import { GROUPS } from '../../src/data/sentences'
import { pages, render, shareTags } from '../../src/entry-server'
import { FRESH, step } from '../../src/sim/session'

it('the command list covers every kind of action the app has', () => {
  const actions = [...GROUPS.runs, ...GROUPS.asks].map((l) => l.action!)
  const kinds = new Set(actions.map((a) => a.type))
  for (const kind of ['open_app', 'open_website', 'web_search', 'type_text', 'switch_window', 'close_window', 'volume', 'set_volume', 'open_file', 'draft_email', 'press_key', 'undo'] as const) expect(kinds).toContain(kind)
  expect(GROUPS.asks.every((l) => ['type_text', 'close_window', 'press_key'].includes(l.action!.type))).toBe(true)
})

it('the results say what the README says', () => {
  const readme = readFileSync(resolve(import.meta.dirname, '../../../README.md'), 'utf8')
  expect(readme).toContain(`${RIGHT} of the ${READINGS} readings were right`)
  expect(readme).toContain(`median ${RESULTS.reading.median.toFixed(1)} seconds over ${RESULTS.reading.sentences} sentences (range ${RESULTS.reading.from} to ${RESULTS.reading.to} seconds)`)
  expect(readme).toContain(`median ${RESULTS.avatar.median} seconds over ${RESULTS.avatar.questions} questions`)
  expect(readme).toContain(`${RESULTS.hands.from} to ${RESULTS.hands.to} frames a second on ${RESULTS.hands.clips} test clips`)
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

const textOf = (html: string) =>
  html
    .replace(/<(noscript|svg|canvas)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/g, '’')
it('the pages keep the copy rules', () => {
  expect(pages).toEqual(['index', 'details', 'live'])
  for (const page of pages) {
    const text = textOf(render(page))
    expect(text).not.toMatch(/\b(unlock|elevate|delve|dive in|leverage|empower|harness|seamless|robust|game-changer|cutting-edge|transformative|synergy|journey)/i)
    expect(text).not.toMatch(/\bnot just\b|\bfirst (?:app|tool|ever)|faster than typ|validated|tested (?:by|with) Deaf/i)
    expect(text).not.toMatch(/\p{Extended_Pictographic}|—/u)
  }
})
it('the first page names the live test last, and never first', () => {
  const html = render('index')
  const nav = /<nav aria-label="Pages">([\s\S]*?)<\/nav>/.exec(html)![1]!
  expect([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['#drive', '/details', '/live'])
  expect(html.lastIndexOf('/live')).toBeGreaterThan(html.indexOf('id="end"'))
})
