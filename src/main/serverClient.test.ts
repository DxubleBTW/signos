import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createServerClient } from './serverClient'

let requests: { url: string; init: RequestInit }[]
let answers: (Response | Error)[]
const client = (code: string | null = 'JUDGE-1234') =>
  createServerClient({
    baseUrl: 'https://signos.test',
    code: () => code,
    fetch: async (url, init) => {
      requests.push({ url: String(url), init: init ?? {} })
      const a = answers.shift()!
      if (a instanceof Error) throw a
      return a
    }
  })
beforeEach(() => {
  vi.useFakeTimers()
  requests = []
  answers = []
})
afterEach(() => vi.useRealTimers())

it('sends the access code as a bearer token and checks the answer', async () => {
  answers = [Response.json({ action: { type: 'open_app', app: 'Spotify' } })]
  expect(await client().interpret('music')).toEqual({ type: 'open_app', app: 'Spotify' })
  expect(requests[0]).toMatchObject({ url: 'https://signos.test/v1/interpret', init: { method: 'POST', body: '{"text":"music"}' } })
  expect(new Headers(requests[0]!.init.headers).get('authorization')).toBe('Bearer JUDGE-1234')
})
it('refuses an action that is not on the list, whatever the server says', async () => {
  answers = [Response.json({ action: { type: 'run_command', command: 'format c:' } })]
  await expect(client().interpret('x')).rejects.toMatchObject({ code: 'upstream_error' })
})
it('ends a call by its id', async () => {
  answers = [Response.json({ ok: true })]
  await client().endCall('call_1')
  expect(requests[0]).toMatchObject({ url: 'https://signos.test/v1/calls/end', init: { method: 'POST', body: '{"callId":"call_1"}' } })
})
it('keeps the message of a refusal', async () => {
  answers = [Response.json({ error: { code: 'daily_limit', message: 'Limit reached.' } }, { status: 429 })]
  await expect(client().session({ handsFree: true, avatar: null })).rejects.toMatchObject({ code: 'daily_limit', message: 'Limit reached.' })
})
it('says so when it is offline or gets something that is not JSON', async () => {
  answers = [new TypeError('fetch failed'), new Response('<html>', { status: 502 })]
  await expect(client().status('A-CODE-123')).rejects.toMatchObject({ code: 'offline' })
  await expect(client().status('A-CODE-123')).rejects.toMatchObject({ code: 'upstream_error' })
})
it('does not call out without a code', async () => {
  await expect(client(null).interpret('x')).rejects.toMatchObject({ code: 'bad_code' })
  expect(requests).toHaveLength(0)
})
it('waits for a recording to be read', async () => {
  const t = { id: 'slrtx_1', status: 'queued', text: null, segments: [] }
  answers = [Response.json(t), Response.json({ ...t, status: 'in_progress' }), Response.json({ ...t, status: 'completed', text: 'Open Chrome.' })]
  const p = client().translate(new ArrayBuffer(2), 'video/webm;codecs=vp8')
  await vi.advanceTimersByTimeAsync(5000)
  expect(await p).toEqual({ text: 'Open Chrome.', segments: [] })
  expect(requests.map((r) => r.init.method)).toEqual(['POST', 'GET', 'GET'])
  expect(new Headers(requests[0]!.init.headers).get('content-type')).toBe('video/webm')
})
it('gives up on a recording that failed', async () => {
  answers = [Response.json({ id: 'slrtx_1', status: 'failed', text: null, segments: [] })]
  await expect(client().translate(new ArrayBuffer(2), 'video/webm')).rejects.toMatchObject({ code: 'upstream_error' })
})
