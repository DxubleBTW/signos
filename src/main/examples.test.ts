import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import type { HandPoints } from '@shared/media'
import { createExamples } from './examples'

let dir: string
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'signos-'))))
afterEach(() => rm(dir, { recursive: true, force: true }))

const sign = (path: (t: number) => [number, number], kind = 1, frames = 40): HandPoints[] =>
  Array.from({ length: frames }, (_, i) => {
    const [x, y] = path(i / (frames - 1))
    return [Array.from({ length: 21 }, (_, p) => (p === 0 ? { x, y } : p === 9 ? { x, y: y - 0.1 } : { x: x + Math.sin(p * kind) / 20, y: y - (p % 5) / 40 }))]
  })
const circle = sign((t) => [0.5 + 0.15 * Math.cos(6.28 * t), 0.5 + 0.2 * Math.sin(6.28 * t)])
const line = sign((t) => [0.2 + 0.6 * t, 0.5])
const drop = sign((t) => [0.5, 0.2 + 0.6 * t], 3)
const none = join('no', 'such', 'file')

it('knows a sentence it was taught, also after a restart', () => {
  const e = createExamples(dir, none)
  expect(e.match(circle)).toBeNull()
  expect(e.learn('Open Notepad', circle)).toBe(true)
  expect(e.learn('Scroll down', line)).toBe(true)
  for (const x of [e, createExamples(dir, none)]) {
    expect(x.match(circle)).toBe('Open Notepad')
    expect(x.match(line)).toBe('Scroll down')
    expect(x.match(drop)).toBeNull()
  }
})
it('refuses moves with nothing in them, and an empty or endless sentence', () => {
  const e = createExamples(dir, none)
  expect(e.learn('Open Notepad', [[], []])).toBe(false)
  expect(e.learn('  ', circle)).toBe(false)
  expect(e.learn('x'.repeat(300), circle)).toBe(false)
  expect(e.taught()).toEqual([])
})
it('counts the same words once, and keeps the newest three', () => {
  const e = createExamples(dir, none)
  for (const words of ['Open Notepad.', 'open notepad', 'OPEN  notepad!', 'open notepad']) e.learn(words, circle)
  expect(e.taught()).toEqual([{ sentence: 'Open Notepad.', times: 3 }])
})
it('two ways to say one thing do not block each other', () => {
  const e = createExamples(dir, none)
  e.learn('Open the calculator', sign((t) => [0.2 + 0.6 * t, 0.5], 1, 44))
  e.learn('Open calculator', sign((t) => [0.2 + 0.6 * t, 0.5], 1, 45))
  expect(e.match(line)).toMatch(/calculator/)
})
it('forgets one sentence, or all of them', async () => {
  const e = createExamples(dir, none)
  e.learn('Open Notepad', circle)
  e.learn('Scroll down', line)
  e.forget('open notepad.')
  expect(e.taught()).toEqual([{ sentence: 'Scroll down', times: 1 }])
  e.forget(null)
  expect(createExamples(dir, none).taught()).toEqual([])
})
it('uses the examples that came with SignOS, but does not call them taught', async () => {
  const other = await mkdtemp(join(tmpdir(), 'signos-'))
  createExamples(other, none).learn('Open Notepad', circle)
  const e = createExamples(dir, join(other, 'signs.json'))
  expect(e.match(circle)).toBe('Open Notepad')
  expect(e.taught()).toEqual([])
  e.forget(null)
  expect(e.match(circle)).toBe('Open Notepad')
  await rm(other, { recursive: true })
})
it('a damaged file is an empty one', async () => {
  await writeFile(join(dir, 'signs.json'), '[{"sentence":"x","moves":[[[1,2]]]}]')
  expect(createExamples(dir, none).taught()).toEqual([])
  await writeFile(join(dir, 'signs.json'), '{broken')
  expect(createExamples(dir, none).match(circle)).toBeNull()
})
it('stays small', () => {
  const e = createExamples(dir, none)
  for (let i = 0; i < 105; i++) e.learn(`Type number ${i}`, circle)
  expect(e.taught()).toHaveLength(100)
  expect(e.taught().at(-1)!.sentence).toBe('Type number 104')
})

it('one IPC-valid 1001-frame take cannot hide all saved signs on restart', () => {
  const e = createExamples(dir, none)
  e.learn('Open Notepad', circle)
  const long = Array.from({ length: 1001 }, (_, i) => line[i % line.length]!)
  e.learn('Scroll down', long)
  expect(createExamples(dir, none).taught()).toContainEqual({ sentence: 'Open Notepad', times: 1 })
})

it('deletes the local signs file when the last sentence is forgotten', async () => {
  const e = createExamples(dir, none)
  e.learn('Open Notepad', circle)
  e.forget('Open Notepad')
  await expect(readFile(join(dir, 'signs.json'), 'utf8')).rejects.toMatchObject({ code: 'ENOENT' })
})
