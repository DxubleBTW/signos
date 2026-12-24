import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** Talks to the running app over Chromium's debugging port. Only used by the check scripts. */

export const PORT = 9341
export const SHOTS = join(import.meta.dirname, '..', 'e2e-shots')
export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
mkdirSync(SHOTS, { recursive: true })

export class Page {
  private ws: WebSocket
  private next = 1
  private waiting = new Map<number, (v: any) => void>()
  readonly errors: string[] = []
  constructor(url: string) {
    this.ws = new WebSocket(url)
    this.ws.onmessage = (m) => {
      const msg = JSON.parse(String(m.data))
      if (msg.id) this.waiting.get(msg.id)?.(msg.result ?? msg)
      if (msg.method === 'Runtime.exceptionThrown') this.errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text)
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error' && !msg.params.entry.text.startsWith('INFO:')) this.errors.push(msg.params.entry.text)
    }
  }
  async ready(): Promise<void> {
    while (this.ws.readyState !== WebSocket.OPEN) await sleep(20)
    await this.send('Runtime.enable')
    await this.send('Log.enable')
  }
  send(method: string, params: object = {}): Promise<any> {
    const id = this.next++
    this.ws.send(JSON.stringify({ id, method, params }))
    return new Promise((r) => this.waiting.set(id, r))
  }
  async run<T>(expression: string): Promise<T> {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result.value
  }
  async shot(name: string): Promise<void> {
    // Windows does not draw a window that is covered or on a sleeping screen, and then no picture ever comes.
    const late = new Promise<null>((r) => setTimeout(() => r(null), 10_000).unref())
    const got = await Promise.race([this.send('Page.captureScreenshot', { format: 'png' }), late])
    if (!got) return console.log(`no picture of ${name}, the window was not drawn`)
    const { data } = got
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(data, 'base64'))
  }
}
export async function page(match: string): Promise<Page> {
  for (let i = 0; i < 150; i++) {
    const list = (await fetch(`http://127.0.0.1:${PORT}/json`).then((r) => r.json(), () => [])) as { url: string; webSocketDebuggerUrl: string }[]
    const found = list.find((t) => t.url.includes(match))
    if (found) {
      const p = new Page(found.webSocketDebuggerUrl)
      await p.ready()
      return p
    }
    await sleep(100)
  }
  throw new Error(`no page ${match}`)
}
