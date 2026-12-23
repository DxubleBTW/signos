import { beforeEach, expect, it, vi } from 'vitest'

/** Stands in for Windows, so no test ever sends a real key. */
const win = vi.hoisted(() => ({ front: 7n, held: new Set<number>(), sent: [] as { vk: number; unit: number; up: boolean }[], accept: Infinity, onSend: (): void => undefined }))

vi.mock('koffi', () => {
  const calls: Record<string, (...args: never[]) => unknown> = {
    GetForegroundWindow: () => win.front,
    GetAsyncKeyState: (key: number) => (win.held.has(key) ? -0x8000 : 0),
    SendInput: (count: number, buf: Buffer) => {
      const taken = Math.min(count, win.accept)
      for (let i = 0; i < taken; i++) win.sent.push({ vk: buf.readUInt16LE(i * 40 + 8), unit: buf.readUInt16LE(i * 40 + 10), up: (buf.readUInt32LE(i * 40 + 12) & 2) !== 0 })
      win.onSend()
      return taken
    }
  }
  const func = (signature: string) => calls[/(\w+)\(/.exec(signature)![1]!] ?? (() => 0)
  return { default: { load: () => ({ func }), proto: () => null } }
})
const { keysUp, press, type } = await import('./user32')

const go = new AbortController().signal
const downs = () => win.sent.filter((k) => !k.up).length
const ups = () => win.sent.filter((k) => k.up).length

beforeEach(() => {
  win.front = 7n
  win.held.clear()
  win.sent = []
  win.accept = Infinity
  win.onSend = () => undefined
  vi.useFakeTimers()
  return () => vi.useRealTimers()
})
async function done<T>(p: Promise<T>): Promise<T> {
  await vi.advanceTimersByTimeAsync(5000)
  return p
}

it('presses a key only in the window it was meant for', async () => {
  expect(await done(press('copy', 7n, go))).toBe(true)
  expect(win.sent.map((k) => [k.vk, k.up])).toEqual([[0x11, false], [0x43, false], [0x43, true], [0x11, true]])
  win.sent = []
  win.front = 8n
  expect(await done(press('copy', 7n, go))).toBe(false)
  expect(win.sent).toEqual([])
})
it('checks the front window after the wait for held keys, not before', async () => {
  win.held.add(0x11)
  const p = press('enter', 7n, go)
  await vi.advanceTimersByTimeAsync(200)
  win.front = 8n
  win.held.clear()
  expect(await done(p)).toBe(false)
  expect(win.sent).toEqual([])
})
it('shows the desktop from any window', async () => {
  win.front = 8n
  expect(await done(press('show_desktop', null, go))).toBe(true)
})
it('does nothing while a modifier key stays down', async () => {
  win.held.add(0x10)
  expect(await done(keysUp(go))).toBe(false)
  expect(await done(press('copy', 7n, go))).toBe(false)
  expect(await done(type(7n, 'hello', go))).toBe(0)
  expect(win.sent).toEqual([])
  win.held.clear()
  expect(await done(keysUp(go))).toBe(true)
})
it('does nothing once it was stopped', async () => {
  const stop = new AbortController()
  win.held.add(0x10)
  const pressing = press('copy', 7n, stop.signal)
  const typing = type(7n, 'hello', stop.signal)
  await vi.advanceTimersByTimeAsync(100)
  stop.abort()
  win.held.clear()
  expect(await done(pressing)).toBe(false)
  expect(await done(typing)).toBe(0)
  expect(win.sent).toEqual([])
})
it('types until it is stopped, another window comes up or a modifier goes down', async () => {
  const text = 'x'.repeat(64)
  expect(await done(type(7n, text, go))).toBe(64)
  const stop = new AbortController()
  win.onSend = () => stop.abort()
  expect(await done(type(7n, text, stop.signal))).toBe(16)
  win.onSend = () => void (win.front = 8n)
  expect(await done(type(7n, text, go))).toBe(16)
  win.front = 7n
  win.onSend = () => void win.held.add(0x11)
  expect(await done(type(7n, text, go))).toBe(16)
})
it('counts only what Windows took, and leaves no key down', async () => {
  win.accept = 5
  expect(await done(type(7n, 'hello', go))).toBe(3)
  expect(downs()).toBe(ups())
  win.sent = []
  win.accept = 1
  expect(await done(press('copy', 7n, go))).toBe(false)
  expect(win.sent.filter((k) => k.vk === 0x11 && k.up).length).toBeGreaterThan(0)
})
