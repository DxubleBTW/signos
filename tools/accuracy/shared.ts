import { join } from 'node:path'

/** Not in the repo: `out` is ignored. */
export const DIR = join(import.meta.dirname, '..', '..', 'out', 'acc', 'clips')

export async function api(path: string, body?: unknown): Promise<any> {
  for (let i = 0; ; i++) {
    const res = await fetch(`https://api.sign-speak.com/v1${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) })
    })
    const json: any = await res.json()
    if (res.ok) return json
    if ((res.status !== 429 && res.status !== 503) || i > 5) throw new Error(`${res.status} ${JSON.stringify(json).slice(0, 200)}`)
    await new Promise((r) => setTimeout(r, 2000 * (i + 1)))
  }
}

export async function pool<T>(items: T[], size: number, work: (item: T) => Promise<unknown>): Promise<void> {
  const rest = [...items]
  await Promise.all(Array.from({ length: size }, async () => { for (let x = rest.shift(); x; x = rest.shift()) await work(x).catch((e) => console.log('ERROR', String(e).slice(0, 200))) }))
}
