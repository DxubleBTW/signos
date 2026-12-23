import { expect, it } from 'vitest'
import { suggest } from './suggest'

const known = { apps: ['Calculator', 'Notepad', 'Google Chrome', 'Spotify'], phrases: ['start work'], past: ['Turn the volume up'] }

it('offers the app that looks most like the misread word', () => {
  expect(suggest('Open the calculater', known)[0]).toBe('Open Calculator')
  expect(suggest('open note pad', known)[0]).toBe('Open Notepad')
})
it('offers the same verb the user signed', () => expect(suggest('close notpad', known)[0]).toBe('Close Notepad'))
it('offers shortcuts and earlier commands', () => {
  expect(suggest('start word', known)).toContain('start work')
  expect(suggest('turn volume', known)).toContain('Turn the volume up')
})
it('offers nothing for talk that looks like no command', () => expect(suggest('my sister is visiting next week', known)).toEqual([]))
it('never repeats the words that did not work, and offers three at most', () => {
  expect(suggest('Open Notepad.', known)).not.toContain('Open Notepad')
  expect(suggest('open', { ...known, apps: Array.from({ length: 40 }, (_, i) => `open${i}`) }).length).toBeLessThanOrEqual(3)
})
