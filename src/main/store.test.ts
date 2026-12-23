import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { defaultSettings } from '@shared/settings'
import { createStore } from './store'

let dir: string
const crypt = { encrypt: (s: string) => Buffer.from([...s].reverse().join('')), decrypt: (b: Buffer) => [...b.toString()].reverse().join('') }
beforeEach(async () => void (dir = await mkdtemp(join(tmpdir(), 'signos-'))))
afterEach(() => rm(dir, { recursive: true, force: true }))

it('starts with the defaults and keeps changes', () => {
  const s = createStore(dir, crypt)
  expect(s.settings()).toEqual(defaultSettings)
  expect(s.update({ textSize: 'large' })).toBe(true)
  expect(createStore(dir, crypt).settings().textSize).toBe('large')
})
it('refuses a bad change and keeps the old value', () => {
  const s = createStore(dir, crypt)
  expect(s.update({ autoRunSeconds: 999 })).toBe(false)
  expect(s.settings().autoRunSeconds).toBe(5)
})
it('keeps the good parts of a damaged file', async () => {
  await writeFile(join(dir, 'settings.json'), JSON.stringify({ theme: 'nord', autoRunSeconds: 'soon', extra: 1, shortcuts: [{ id: 'a', phrase: 'x y', action: { type: 'run' } }] }))
  expect(createStore(dir, crypt).settings()).toEqual({ ...defaultSettings, theme: 'nord' })
  await writeFile(join(dir, 'settings.json'), '{broken')
  expect(createStore(dir, crypt).settings()).toEqual(defaultSettings)
})
it('stores the access code encrypted only', async () => {
  createStore(dir, crypt).setCode('JUDGE-1234')
  expect(createStore(dir, crypt).code()).toBe('JUDGE-1234')
  expect(await readFile(join(dir, 'access.bin'), 'utf8')).not.toContain('JUDGE')
  createStore(dir, crypt).setCode(null)
  expect(createStore(dir, crypt).code()).toBeNull()
})
