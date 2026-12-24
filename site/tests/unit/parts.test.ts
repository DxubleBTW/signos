import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { percent, RESULTS } from '../../src/data/results'
import { GROUPS } from '../../src/data/sentences'
import { pages, render, shareTags } from '../../src/entry-server'
import { movesOfLine, OTHER, sameMove, SIGNED } from '../../src/details/moves'
import { FRESH, step } from '../../src/sim/session'

it('the command list covers every kind of action the app has', () => {
  const actions = [...GROUPS.runs, ...GROUPS.asks].map((l) => l.action!)
  const kinds = new Set(actions.map((a) => a.type))
  for (const kind of ['open_app', 'open_website', 'web_search', 'type_text', 'switch_window', 'close_window', 'volume', 'set_volume', 'open_file', 'draft_email', 'press_key', 'undo'] as const) expect(kinds).toContain(kind)
  expect(GROUPS.asks.every((l) => ['type_text', 'close_window', 'press_key'].includes(l.action!.type))).toBe(true)
})

it('the results say what the README says', () => {
  const readme = readFileSync(resolve(import.meta.dirname, '../../../README.md'), 'utf8')
  const { ways, tries, live, misread } = RESULTS
  const [words, moves, taught] = ways
  expect(readme).toContain(`${RESULTS.commands} commands signed by two avatars each: ${words.right} of ${tries} right (${percent(words.right)}%) from the words alone, ${moves.right} of ${tries} (${percent(moves.right)}%) with the movement examples that come with SignOS, and ${taught.right} of ${tries} (${percent(taught.right)}%) after each command was taught once`)
  expect(readme).toContain(`Wrong actions offered fell from ${words.wrong} to ${moves.wrong}. All ${RESULTS.ordinary.of} ordinary sentences were left alone`)
  expect(readme).toContain(`Live, through the finished app: ${live.clips} clips`)
  expect(readme).toContain(`${live.right} of ${live.commands} commands ended in the right action, and SignOS left all ${live.ordinary} ordinary sentences alone`)
  expect(live.wrong).toHaveLength(live.commands - live.right)
  expect(readme).toContain(`"${misread.signed}" became a search for "${misread.query}"`)
  expect(readme).toContain(`on ${RESULTS.screens} screens`)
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
  expect([...nav.matchAll(/href="([^"]+)"/g)].map((m) => m[1])).toEqual(['#try', '/details', '/live'])
  expect(html.lastIndexOf('/live')).toBeGreaterThan(html.indexOf('id="end"'))
})

it('a line that is drawn again is known, and another one is not', () => {
  const put = (shape: typeof SIGNED, x: number, y: number, k: number) => movesOfLine(shape.map((p) => ({ x: x + p.x * k, y: y + p.y * k })), 400)!
  const known = put(SIGNED, 200, 200, 260)
  expect(sameMove(put(SIGNED, 420, 150, 250), known)).toBe(true)
  expect(sameMove(put(SIGNED, 300, 220, 280), known)).toBe(true)
  expect(sameMove(put(OTHER, 200, 200, 260), known)).toBe(false)
  // The same line backwards is another movement.
  expect(sameMove(put([...SIGNED].reverse(), 200, 200, 260), known)).toBe(false)
  const line = [0, 1, 2, 3, 4, 5].map((i) => ({ x: i * 50, y: 0 }))
  expect(sameMove(movesOfLine(line, 400)!, known)).toBe(false)
  expect(movesOfLine(line.slice(0, 2), 400)).toBeNull()
})
it('a sentence that is known by its movement keeps its wrong words on show and waits for Yes', () => {
  const { signed, read } = RESULTS.rescued
  const s = step(FRESH, { type: 'sign', sentence: signed, heard: read, atOnce: true })
  expect(s.offer).toMatchObject({ question: 'Show the desktop?', needsYes: true, left: null, warnings: ['SignOS knew this by how your hands moved. Check that it is what you meant.'] })
  expect([s.sentence, s.heard]).toEqual([signed, read])
  expect(step(s, { type: 'answer', yes: true }).desktop.bare).toBe(true)
  // The next sentence starts clean.
  expect(step(s, { type: 'sign', sentence: 'Open Notepad', atOnce: true }).heard).toBeNull()
})

it('the first page says little', () => {
  const words = textOf(/<main[\s\S]*<\/main>/.exec(render('index'))![0]).split(/\s+/).filter(Boolean)
  expect(words.length).toBeLessThanOrEqual(75)
})
