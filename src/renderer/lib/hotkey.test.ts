import { describe, expect, it } from 'vitest'
import { formatAccelerator, readHotkey, type KeyLike } from './hotkey'

const key = (code: string, mods: Partial<KeyLike> = {}, k = code): KeyLike => ({
  key: k,
  code,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  metaKey: false,
  ...mods
})

describe('readHotkey', () => {
  it('builds Control+Alt+S', () => {
    expect(readHotkey(key('KeyS', { ctrlKey: true, altKey: true }, 's'))).toEqual({ kind: 'done', accelerator: 'Control+Alt+S' })
  })

  it('orders modifiers the same way every time', () => {
    expect(readHotkey(key('Digit1', { shiftKey: true, metaKey: true, ctrlKey: true }, '!'))).toEqual({
      kind: 'done',
      accelerator: 'Control+Shift+Super+1'
    })
  })

  it('uses the physical key, so Shift does not change the name', () => {
    expect(readHotkey(key('Digit5', { ctrlKey: true, shiftKey: true }, '%'))).toEqual({ kind: 'done', accelerator: 'Control+Shift+5' })
  })

  it('allows an F key alone', () => {
    expect(readHotkey(key('F9'))).toEqual({ kind: 'done', accelerator: 'F9' })
  })

  it('maps arrows, space and punctuation to accelerator names', () => {
    expect(readHotkey(key('ArrowUp', { altKey: true }))).toEqual({ kind: 'done', accelerator: 'Alt+Up' })
    expect(readHotkey(key('Space', { ctrlKey: true, altKey: true }, ' '))).toEqual({ kind: 'done', accelerator: 'Control+Alt+Space' })
    expect(readHotkey(key('Numpad0', { ctrlKey: true }))).toEqual({ kind: 'done', accelerator: 'Control+num0' })
  })

  it('always lets the user out with Tab or Escape, even with modifiers held', () => {
    expect(readHotkey(key('Tab', {}, 'Tab'))).toEqual({ kind: 'leave' })
    expect(readHotkey(key('Tab', { shiftKey: true }, 'Tab'))).toEqual({ kind: 'leave' })
    expect(readHotkey(key('Escape', {}, 'Escape'))).toEqual({ kind: 'cancel' })
    expect(readHotkey(key('Escape', { ctrlKey: true }, 'Escape'))).toEqual({ kind: 'cancel' })
  })

  it('waits while only modifiers are down', () => {
    expect(readHotkey(key('ControlLeft', { ctrlKey: true }, 'Control'))).toEqual({ kind: 'partial', held: ['Control'] })
    expect(readHotkey(key('AltRight', { ctrlKey: true, altKey: true }, 'Alt'))).toEqual({ kind: 'partial', held: ['Control', 'Alt'] })
  })

  it('refuses a letter with no modifier or with Shift only', () => {
    expect(readHotkey(key('KeyA', {}, 'a')).kind).toBe('invalid')
    expect(readHotkey(key('KeyA', { shiftKey: true }, 'A')).kind).toBe('invalid')
  })

  it('refuses keys that Windows or most apps already use', () => {
    expect(readHotkey(key('KeyC', { ctrlKey: true }, 'c')).kind).toBe('invalid')
    expect(readHotkey(key('F4', { altKey: true })).kind).toBe('invalid')
  })

  it('refuses keys with no accelerator name', () => {
    expect(readHotkey(key('IntlBackslash', { ctrlKey: true })).kind).toBe('invalid')
  })
})

describe('formatAccelerator', () => {
  it('writes keys the way people say them', () => {
    expect(formatAccelerator('Control+Alt+S')).toBe('Ctrl + Alt + S')
    expect(formatAccelerator('Super+Shift+F2')).toBe('Windows + Shift + F2')
    expect(formatAccelerator('CommandOrControl+Up')).toBe('Ctrl + Up arrow')
  })
})
