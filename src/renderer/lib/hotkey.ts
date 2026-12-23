/**
 * Turns key presses into Electron accelerator strings, for example "Control+Alt+S".
 * Pure, so it can be tested without a browser.
 */

export interface KeyLike {
  key: string
  code: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
  metaKey: boolean
}

export type HotkeyStep =
  /** Tab: stop recording and let focus move on. */
  | { kind: 'leave' }
  /** Escape: stop recording and keep the old key. */
  | { kind: 'cancel' }
  /** Only modifier keys are down so far. */
  | { kind: 'partial'; held: string[] }
  | { kind: 'invalid'; message: string }
  | { kind: 'done'; accelerator: string }

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
  'OSLeft',
  'OSRight'
])

const NAMED_CODES: Record<string, string> = {
  Space: 'Space',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  PrintScreen: 'PrintScreen',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec'
}

/** Key combinations that Windows or almost every app already uses. */
const TAKEN = new Map<string, string>([
  ['Control+C', 'Ctrl + C copies text.'],
  ['Control+V', 'Ctrl + V pastes text.'],
  ['Control+X', 'Ctrl + X cuts text.'],
  ['Control+Z', 'Ctrl + Z undoes typing.'],
  ['Control+Y', 'Ctrl + Y redoes typing.'],
  ['Control+A', 'Ctrl + A selects everything.'],
  ['Control+S', 'Ctrl + S saves files.'],
  ['Control+W', 'Ctrl + W closes tabs.'],
  ['Alt+F4', 'Alt + F4 closes windows.'],
  ['Alt+Space', 'Alt + Space opens the window menu.'],
  ['Control+Alt+Delete', 'Windows uses Ctrl + Alt + Delete.'],
  ['Super+L', 'Windows uses this to lock the computer.'],
  ['Super+D', 'Windows uses this to show the desktop.']
])

function modifiersOf(e: KeyLike): string[] {
  const held: string[] = []
  if (e.ctrlKey) held.push('Control')
  if (e.altKey) held.push('Alt')
  if (e.shiftKey) held.push('Shift')
  if (e.metaKey) held.push('Super')
  return held
}

/** The accelerator name of the main key, or null if it cannot be used. */
export function keyName(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) return letter[1] ?? null
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) return digit[1] ?? null
  const numpad = /^Numpad([0-9])$/.exec(code)
  if (numpad) return `num${numpad[1]}`
  const fn = /^F([0-9]{1,2})$/.exec(code)
  if (fn) {
    const n = Number(fn[1])
    return n >= 1 && n <= 24 ? `F${n}` : null
  }
  return NAMED_CODES[code] ?? null
}

/** Reads one keydown while the recorder is listening. */
export function readHotkey(e: KeyLike): HotkeyStep {
  if (e.key === 'Tab' || e.code === 'Tab') return { kind: 'leave' }
  if (e.key === 'Escape' || e.code === 'Escape') return { kind: 'cancel' }

  const held = modifiersOf(e)
  if (MODIFIER_CODES.has(e.code) || ['Control', 'Alt', 'Shift', 'Meta', 'OS', 'AltGraph'].includes(e.key)) {
    return { kind: 'partial', held }
  }

  const name = keyName(e.code)
  if (!name) {
    return { kind: 'invalid', message: 'That key cannot be used. Try a letter, a number or an F key.' }
  }

  const isFunctionKey = /^F[0-9]+$/.test(name)
  const hasStrongModifier = e.ctrlKey || e.altKey || e.metaKey
  if (!isFunctionKey && !hasStrongModifier) {
    return {
      kind: 'invalid',
      message: e.shiftKey
        ? 'Shift is not enough. Hold Ctrl, Alt or the Windows key as well.'
        : 'Hold Ctrl, Alt or the Windows key, then press a letter or number.'
    }
  }

  const accelerator = [...held, name].join('+')
  const taken = TAKEN.get(accelerator)
  if (taken) return { kind: 'invalid', message: `${taken} Pick another key.` }
  return { kind: 'done', accelerator }
}

const DISPLAY: Record<string, string> = {
  Control: 'Ctrl',
  CommandOrControl: 'Ctrl',
  CmdOrCtrl: 'Ctrl',
  Ctrl: 'Ctrl',
  Super: 'Windows',
  Meta: 'Windows',
  Up: 'Up arrow',
  Down: 'Down arrow',
  Left: 'Left arrow',
  Right: 'Right arrow'
}

/** "Control+Alt+S" becomes "Ctrl + Alt + S". */
export function formatAccelerator(accelerator: string): string {
  if (!accelerator) return ''
  // A "+" key is written "Plus" in accelerators, so splitting on "+" is safe.
  return accelerator
    .split('+')
    .map((part) => DISPLAY[part] ?? (part.startsWith('num') && part.length > 3 ? `Num ${part.slice(3)}` : part))
    .join(' + ')
}
