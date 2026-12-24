import koffi from 'koffi'
import type { KeyCommand } from '@shared/actions'
import type { OpenWindow } from './desktop'

type Handle = bigint

const user32 = koffi.load('user32.dll')
const kernel32 = koffi.load('kernel32.dll')
const advapi32 = koffi.load('advapi32.dll')
const dwmapi = koffi.load('dwmapi.dll')

const EnumProc = koffi.proto('bool __stdcall SignosEnumProc(intptr_t hwnd, intptr_t param)')
const EnumWindows = user32.func('bool __stdcall EnumWindows(SignosEnumProc *cb, intptr_t param)')
const IsWindow = user32.func('bool __stdcall IsWindow(intptr_t h)')
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t h)')
const IsWindowArranged = user32.func('bool __stdcall IsWindowArranged(intptr_t h)')
const IsIconic = user32.func('bool __stdcall IsIconic(intptr_t h)')
const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr_t h, int cmd)')
const GetWindow = user32.func('intptr_t __stdcall GetWindow(intptr_t h, uint cmd)')
const GetWindowLong = user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t h, int index)')
const GetWindowText = user32.func('int __stdcall GetWindowTextW(intptr_t h, _Out_ void *text, int max)')
const GetClassName = user32.func('int __stdcall GetClassNameW(intptr_t h, _Out_ void *text, int max)')
const GetThread = user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t h, _Out_ uint32_t *pid)')
const GetForeground = user32.func('intptr_t __stdcall GetForegroundWindow()')
const SetForeground = user32.func('bool __stdcall SetForegroundWindow(intptr_t h)')
const BringToTop = user32.func('bool __stdcall BringWindowToTop(intptr_t h)')
const AttachInput = user32.func('bool __stdcall AttachThreadInput(uint32_t a, uint32_t b, bool attach)')
const SendInput = user32.func('uint32_t __stdcall SendInput(uint32_t count, void *inputs, int size)')
const KeyState = user32.func('int16_t __stdcall GetAsyncKeyState(int key)')
const LockWorkStation = user32.func('bool __stdcall LockWorkStation()')
const PostMessage = user32.func('bool __stdcall PostMessageW(intptr_t h, uint32_t msg, uintptr_t w, intptr_t l)')
const CurrentThread = kernel32.func('uint32_t __stdcall GetCurrentThreadId()')
const OpenProcess = kernel32.func('intptr_t __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)')
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr_t h)')
const ImageName = kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr_t p, uint32_t flags, _Out_ void *name, _Inout_ uint32_t *size)')
const OpenToken = advapi32.func('bool __stdcall OpenProcessToken(intptr_t p, uint32_t access, _Out_ intptr_t *token)')
const TokenInfo = advapi32.func('bool __stdcall GetTokenInformation(intptr_t t, int kind, _Out_ uint32_t *info, uint32_t size, _Out_ uint32_t *used)')
const DwmGet = dwmapi.func('int32_t __stdcall DwmGetWindowAttribute(intptr_t h, uint32_t attr, _Out_ uint32_t *value, uint32_t size)')

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
const big = (h: unknown): Handle => BigInt(h as number)

function readText(call: (buf: Buffer) => number): string {
  const buf = Buffer.alloc(1024)
  const n = call(buf)
  return buf.toString('utf16le', 0, Math.max(0, n) * 2)
}
const titleOf = (h: Handle) => readText((b) => GetWindowText(h, b, 511)).trim()
const classOf = (h: Handle) => readText((b) => GetClassName(h, b, 511))

function pidOf(h: Handle): number {
  const pid = [0]
  GetThread(h, pid)
  return pid[0]!
}

const programNames = new Map<number, string>()
function programOf(pid: number): string {
  const known = programNames.get(pid)
  if (known !== undefined) return known
  let name = ''
  const p = OpenProcess(0x1000, false, pid)
  if (p) {
    const buf = Buffer.alloc(2048)
    const size = [1023]
    if (ImageName(p, 0, buf, size)) name = buf.toString('utf16le', 0, size[0]! * 2).split('\\').at(-1)!.replace(/\.exe$/i, '')
    CloseHandle(p)
  }
  if (programNames.size > 500) programNames.clear()
  programNames.set(pid, name)
  return name
}

/** Parts of Windows itself that look like windows. */
const SHELL_CLASSES = new Set(['Progman', 'WorkerW', 'Shell_TrayWnd', 'Shell_SecondaryTrayWnd', 'Windows.UI.Core.CoreWindow', 'XamlExplorerHostIslandWindow'])

function isUserWindow(h: Handle): boolean {
  if (!IsWindowVisible(h) || pidOf(h) === process.pid) return false
  const style = Number(big(GetWindowLong(h, -20)) & 0xffffffffn)
  if (style & 0x80 || (style & 0x08000000 && !(style & 0x40000))) return false // tool windows, and ones that never take focus
  if (big(GetWindow(h, 4)) !== 0n && !(style & 0x40000)) return false // owned by another window
  const cloaked = [0]
  DwmGet(h, 14, cloaked, 4)
  return cloaked[0] === 0 && !SHELL_CLASSES.has(classOf(h))
}

const info = (h: Handle): OpenWindow => ({ id: h, title: titleOf(h), program: programOf(pidOf(h)) })

/** Front to back. */
export function listWindows(): OpenWindow[] {
  const found: OpenWindow[] = []
  EnumWindows((raw: unknown) => {
    const h = big(raw)
    if (isUserWindow(h)) {
      const w = info(h)
      if (w.title) found.push(w)
    }
    return true
  }, 0)
  return found
}
void EnumProc

/** The window in use, or null when it is ours, part of Windows, or has no title to show the user. */
export function windowInUse(): OpenWindow | null {
  const h = big(GetForeground())
  const w = h !== 0n && isUserWindow(h) ? info(h) : null
  return w?.title ? w : null
}

export const isOpen = (h: Handle): boolean => Boolean(IsWindow(h)) && Boolean(IsWindowVisible(h))

export function canControl(h: Handle): boolean {
  const p = OpenProcess(0x1000, false, pidOf(h))
  if (!p) return false
  try {
    const token = [0]
    if (!OpenToken(p, 0x8, token)) return false
    const elevated = [0]
    const ok = TokenInfo(token[0], 20, elevated, 4, [0])
    CloseHandle(token[0])
    return Boolean(ok) && elevated[0] === 0
  } finally {
    CloseHandle(p)
  }
}

const KEYUP = 2
const UNICODE = 4
/** `INPUT` for 64-bit Windows: 40 bytes, keyboard data from byte 8. */
function send(keys: { vk?: number; unit?: number; up?: boolean }[]): number {
  const buf = Buffer.alloc(40 * keys.length)
  keys.forEach((k, i) => {
    buf.writeUInt32LE(1, i * 40)
    buf.writeUInt16LE(k.vk ?? 0, i * 40 + 8)
    buf.writeUInt16LE(k.unit ?? 0, i * 40 + 10)
    buf.writeUInt32LE((k.up ? KEYUP : 0) | (k.unit === undefined ? 0 : UNICODE), i * 40 + 12)
  })
  return SendInput(keys.length, buf, 40)
}

export async function focus(h: Handle, signal?: AbortSignal): Promise<boolean> {
  if (signal?.aborted || !isOpen(h)) return false
  const inFront = () => big(GetForeground()) === h
  if (IsIconic(h)) ShowWindow(h, 9)
  if (inFront()) return true
  const attempts = [
    () => SetForeground(h),
    () => {
      // Windows lets the process that sent the last input change the front window. 0xE8 is an unassigned key.
      send([{ vk: 0xe8 }, { vk: 0xe8, up: true }])
      SetForeground(h)
    },
    () => {
      const other = GetThread(GetForeground(), [0])
      const mine = CurrentThread()
      AttachInput(mine, other, true)
      BringToTop(h)
      SetForeground(h)
      AttachInput(mine, other, false)
    }
  ]
  for (const attempt of attempts) {
    if (signal?.aborted) return false
    attempt()
    for (let i = 0; i < 6; i++) {
      if (inFront()) {
        await wait(60)
        return inFront()
      }
      await wait(25)
    }
  }
  return false
}

/** WM_CLOSE, the same as the X button. The app can still ask about unsaved work. */
export const close = (h: Handle): void => void PostMessage(h, 0x10, 0, 0)

/** Held Ctrl, Alt, Shift or Windows keys would turn typing into shortcuts. */
const modifierHeld = () => [0x10, 0x11, 0x12, 0x5b, 0x5c].some((k) => KeyState(k) & 0x8000)

/** Waits up to two seconds for the user to let go of them. False if one is still down. */
export async function keysUp(signal: AbortSignal): Promise<boolean> {
  for (let i = 0; i < 40 && modifierHeld() && !signal.aborted; i++) await wait(50)
  return !modifierHeld()
}

/** Everything that has to be true at the very moment keys are sent. */
const maySend = (h: Handle | null, signal: AbortSignal) => !signal.aborted && !modifierHeld() && (h === null || big(GetForeground()) === h)

export async function type(h: Handle, text: string, signal: AbortSignal): Promise<number> {
  await keysUp(signal)
  let done = 0
  for (const piece of text.match(/[\s\S]{1,16}/gu) ?? []) {
    if (!maySend(h, signal)) break
    const units = Array.from({ length: piece.length }, (_, i) => piece.charCodeAt(i))
    const keys = units.flatMap((unit) => [{ unit }, { unit, up: true }])
    const taken = send(keys)
    done += Math.ceil(taken / 2)
    if (taken < keys.length) {
      // Windows took only some of them. Do not leave the last one down.
      if (taken % 2) send([keys[taken]!])
      break
    }
    await wait(15)
  }
  return done
}

const CTRL = 0x11
const SHIFT = 0x10
const ALT = 0x12
const WIN = 0x5b
/** Done by asking Windows, not with keys. */
type Asked = 'minimize' | 'maximize' | 'lock'
const COMBOS: Record<Exclude<KeyCommand, Asked> | 'undo', number[]> = {
  cut: [CTRL, 0x58],
  delete: [0x2e],
  backspace: [0x08],
  redo: [CTRL, 0x59],
  print: [CTRL, 0x50],
  find: [CTRL, 0x46],
  next_field: [0x09],
  previous_field: [SHIFT, 0x09],
  up: [0x26],
  down: [0x28],
  left: [0x25],
  right: [0x27],
  page_top: [CTRL, 0x24],
  page_bottom: [CTRL, 0x23],
  go_forward: [ALT, 0x27],
  refresh: [0x74],
  close_tab: [CTRL, 0x57],
  reopen_tab: [CTRL, SHIFT, 0x54],
  next_tab: [CTRL, 0x09],
  previous_tab: [CTRL, SHIFT, 0x09],
  zoom_in: [CTRL, 0xbb],
  zoom_out: [CTRL, 0xbd],
  zoom_reset: [CTRL, 0x30],
  full_screen: [0x7a],
  snap_left: [WIN, 0x25],
  snap_right: [WIN, 0x27],
  all_windows: [WIN, 0x09],
  start_menu: [WIN],
  screenshot: [WIN, 0x2c],
  live_captions: [WIN, CTRL, 0x4c],
  play_pause: [0xb3],
  next_track: [0xb0],
  previous_track: [0xb1],
  copy: [CTRL, 0x43],
  paste: [CTRL, 0x56],
  select_all: [CTRL, 0x41],
  save: [CTRL, 0x53],
  undo: [CTRL, 0x5a],
  enter: [0x0d],
  escape: [0x1b],
  scroll_up: [0x21],
  scroll_down: [0x22],
  go_back: [0x12, 0x25],
  new_tab: [CTRL, 0x54],
  show_desktop: [0x5b, 0x44]
}
/** `h` is the window that has to be in front. Null is only for keys that go to Windows itself. False if nothing was pressed. */
export async function press(key: KeyCommand | 'undo', h: Handle | null, signal: AbortSignal, again = false): Promise<boolean> {
  await keysUp(signal)
  if (!maySend(h, signal)) return false
  if (key === 'lock') return Boolean(LockWorkStation())
  if (key === 'minimize' || key === 'maximize') {
    if (h === null) return false
    ShowWindow(h, key === 'minimize' ? 6 : 3)
    await wait(50)
    return true
  }
  const combo = COMBOS[key]
  const up = combo.toReversed().map((vk) => ({ vk, up: true }))
  const all = send([...combo.map((vk) => ({ vk })), ...up]) === combo.length * 2
  // A key that went down without coming up would change everything the user types next.
  if (!all) for (const k of up) send([k])
  await wait(50)
  // From the other half, Windows first puts the window back where it was. The second press moves it over.
  if (all && !again && (key === 'snap_left' || key === 'snap_right')) {
    await wait(300)
    if (h !== null && !IsWindowArranged(h)) return press(key, h, signal, true)
  }
  return all
}
