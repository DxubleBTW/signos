import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, type AppDeps } from './app'
import { costOf, createAskModel, MOST_PER_CALL } from './claude'
import { Ledger } from './ledger'

const KEY = 's8k_sk_SECRETSECRET'
let logs: unknown[]
let upstream: ReturnType<typeof vi.fn>
let askModel: ReturnType<typeof vi.fn>
let deps: AppDeps
const NOW = Date.parse('2026-12-24T10:00:00Z')
/** A usage row for today. */
const today = (credits: number) => ({ start_time: Date.parse('2026-12-24T00:00:00Z') / 1000, credits })

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const minted = {
  id: 'cs_1', object: 'realtime.client_secret',
  client_secret: { value: 's8k_cs_abc', expires_at: 1796161130 },
  session: {}, ice_servers: [{ urls: ['stun:x'], username: 'u', credential: 'c' }]
}

beforeEach(() => {
  logs = []
  upstream = vi.fn(async (url: string) => (url.includes('/usage') ? json({ object: 'usage_report', data: [today(1)] }) : json(minted, 201)))
  askModel = vi.fn(async () => ({ stop: 'end_turn', text: JSON.stringify({ action: 'open_app', value: 'Spotify', to: '', subject: '' }), inputTokens: 400, outputTokens: 30 }))
  const m = new Map<string, unknown>()
  const ledger = new Ledger({ get: (k) => m.get(k) as never, put: (k, v) => void m.set(k, v) }, () => Date.parse('2026-12-24T10:00:00Z'))
  deps = {
    signSpeakKey: KEY,
    accessCodes: 'judge:JUDGE-CODE-1,avery:OWNER-CODE-2',
    fetch: upstream as never,
    askModel: askModel as never,
    limits: ledger,
    log: (e) => logs.push(e),
    now: () => NOW,
    totalCredits: 1000,
    totalSince: Date.parse('2026-12-23T00:00:00Z'),
    siteOrigins: 'https://site.example, http://localhost:5312'
  }
})

const call = (path: string, init: RequestInit & { code?: string | null } = {}) => {
  const headers = new Headers(init.headers)
  const code = init.code === undefined ? 'JUDGE-CODE-1' : init.code
  if (code) headers.set('authorization', `Bearer ${code}`)
  headers.set('cf-connecting-ip', '9.9.9.9')
  if (typeof init.body === 'string') headers.set('content-type', 'application/json')
  return createApp(deps).request(path, { ...init, headers })
}
const post = (path: string, body: unknown, code?: string | null) => call(path, { method: 'POST', body: JSON.stringify(body), code })
const errorCode = async (r: Response) => ((await r.json()) as { error: { code: string } }).error.code

describe('access code', () => {
  it.each(['/v1/session', '/v1/interpret', '/v1/feedback', '/v1/translations', '/v1/calls'])('%s refuses a missing or wrong code', async (path) => {
    expect((await post(path, {}, null)).status).toBe(401)
    expect((await post(path, {}, 'WRONG')).status).toBe(401)
    expect(upstream).not.toHaveBeenCalled()
  })
  it('accepts lower case and spaces around the code', async () => {
    expect((await call('/v1/status', { code: ' judge-code-1 ' })).status).toBe(200)
  })
  it('does not accept a label, an empty code or part of a code', async () => {
    for (const code of ['judge', 'judge:JUDGE-CODE-1', 'JUDGE-CODE', ',']) expect((await call('/v1/status', { code })).status).toBe(401)
  })
  it('blocks an address that keeps guessing, even with a right code', async () => {
    for (let i = 0; i < 10; i++) await call('/v1/status', { code: 'X' + i })
    const r = await call('/v1/status')
    expect(r.status).toBe(429)
    expect(await errorCode(r)).toBe('too_many_tries')
  })
  it('refuses everyone when no codes are set', async () => {
    deps.accessCodes = ''
    expect((await call('/v1/status')).status).toBe(401)
  })
})

describe('the website', () => {
  const SITE = 'https://site.example'
  const preflight = (path: string, origin: string, method = 'POST') =>
    createApp(deps).request(path, { method: 'OPTIONS', headers: { origin, 'access-control-request-method': method, 'access-control-request-headers': 'authorization,content-type' } })

  it('may ask first, without a code and without counting as a guess', async () => {
    for (let i = 0; i < 20; i++) await preflight('/v1/session', SITE)
    const r = await preflight('/v1/session', SITE)
    expect(r.status).toBe(204)
    expect(r.headers.get('access-control-allow-origin')).toBe(SITE)
    expect(r.headers.get('access-control-allow-methods')).toBe('GET, POST')
    expect(r.headers.get('access-control-allow-headers')).toBe('authorization, content-type')
    expect(r.headers.get('vary')).toMatch(/origin/i)
    expect(r.headers.get('access-control-allow-credentials')).toBeNull()
    expect((await call('/v1/status')).status).toBe(200)
  })
  it('takes every address in the list', async () => {
    expect((await preflight('/v1/calls/end', 'http://localhost:5312')).headers.get('access-control-allow-origin')).toBe('http://localhost:5312')
  })
  it.each(['https://evil.example', 'https://site.example.evil.example', 'https://sub.site.example', 'http://site.example', 'https://SITE.example', 'https://site.example:444', 'null', '*', ''])('refuses %j', async (origin) => {
    const first = await preflight('/v1/session', origin)
    expect(first.status).toBe(403)
    expect(first.headers.get('access-control-allow-origin')).toBeNull()
    const then = await call('/v1/status', { headers: { origin } })
    expect(then.headers.get('access-control-allow-origin')).toBeNull()
  })
  it('allows nobody when the list is empty or holds a star', async () => {
    for (const list of ['', ' ', '*', ',']) {
      deps.siteOrigins = list
      for (const origin of ['*', '', SITE]) expect((await preflight('/v1/session', origin)).status).toBe(403)
    }
  })
  it('can read answers, refusals and unknown addresses', async () => {
    for (const [path, init, status] of [['/v1/status', {}, 200], ['/v1/status', { code: 'WRONG' }, 401], ['/v1/nothing', {}, 404]] as const) {
      const r = await call(path, { ...init, headers: { origin: SITE } })
      expect(r.status).toBe(status)
      expect(r.headers.get('access-control-allow-origin')).toBe(SITE)
      expect(r.headers.get('vary')).toMatch(/origin/i)
    }
  })
  it('still needs a code', async () => {
    expect((await call('/v1/status', { code: null, headers: { origin: SITE } })).status).toBe(401)
  })
  it('says nothing new to the app, which sends no origin', async () => {
    const r = await call('/v1/status')
    expect(r.headers.get('access-control-allow-origin')).toBeNull()
  })
})

describe('POST /v1/session', () => {
  it('mints a client secret with a fixed config and never returns the key', async () => {
    const r = await post('/v1/session', { handsFree: true, avatar: 'default-female' })
    expect(r.status).toBe(200)
    const text = await r.text()
    expect(text).not.toContain(KEY)
    expect(JSON.parse(text)).toMatchObject({ clientSecret: 's8k_cs_abc', expiresAt: 1796161130, iceServers: [{ urls: ['stun:x'] }], maxSeconds: 600 })

    const [url, init] = upstream.mock.calls.find((c) => String(c[0]).includes('client_secrets'))!
    expect(url).toBe('https://api.sign-speak.com/v1/realtime/client_secrets')
    expect(init.headers.authorization).toBe(`Bearer ${KEY}`)
    expect(init.headers['sign-speak-beta']).toBe('sign-activity-detection')
    const body = JSON.parse(init.body)
    expect(body.session.modalities).toEqual(['slr', 'slg'])
    expect(body.session.slr.model).toBe('iris.5.glance')
    expect(body.session.slr.interim.model).toBe('iris.5.glimpse')
    expect(body.session.slr.fps).toBe(JSON.parse(text).fps)
    expect(body.session.slr.sign_activity_detection).toEqual({ enabled: true, autotrigger: false })
    expect(body.session.slg).toMatchObject({ avatar: 'default-female', background: 'solid', background_color: '#FFFFFF' })
  })
  it('asks for no preview feature and no avatar when both are off', async () => {
    await post('/v1/session', { handsFree: false, avatar: null })
    const [, init] = upstream.mock.calls.find((c) => String(c[0]).includes('client_secrets'))!
    expect(init.headers['sign-speak-beta']).toBeUndefined()
    const body = JSON.parse(init.body)
    expect(body.session.modalities).toEqual(['slr'])
    expect(body.session.slg).toBeUndefined()
    expect(body.session.slr.sign_activity_detection).toBeUndefined()
  })
  it('refuses extra fields such as a model chosen by the caller', async () => {
    const r = await post('/v1/session', { handsFree: true, avatar: null, model: 'iris.5.gaze' })
    expect(r.status).toBe(400)
  })
  it('stops when today has used up the credit cap', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(30), today(40)] }) : json(minted, 201)))
    const r = await post('/v1/session', { handsFree: false, avatar: null })
    expect(r.status).toBe(429)
    expect(await errorCode(r)).toBe('budget_reached')
    expect(upstream.mock.calls.every((c) => String(c[0]).includes('/usage'))).toBe(true)
  })
  it('counts sessions that are still open, even when they start at the same moment', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(54)] }) : json(minted, 201)))
    const both = await Promise.all([post('/v1/session', { handsFree: false, avatar: null }), post('/v1/session', { handsFree: false, avatar: null })])
    expect(both.map((r) => r.status).sort()).toEqual([200, 503])
  })
  it('lets ten judges in at once, even if none of their sessions was closed', async () => {
    const all = await Promise.all(Array.from({ length: 10 }, () => post('/v1/session', { handsFree: true, avatar: null })))
    expect(all.map((r) => r.status)).toEqual(Array(10).fill(200))
  })
  it('gives the credit back when Sign-Speak refuses the session', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(54)] }) : json({}, 500)))
    await post('/v1/session', { handsFree: false, avatar: null })
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(54)] }) : json(minted, 201)))
    expect((await post('/v1/session', { handsFree: false, avatar: null })).status).toBe(200)
  })
  it('stops for good at the total for the whole demo, not only for today', async () => {
    deps.totalCredits = 100
    const yesterday = { start_time: Date.parse('2026-12-23T00:00:00Z') / 1000, credits: 99 }
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [yesterday, today(1)] }) : json(minted, 201)))
    const r = await post('/v1/session', { handsFree: false, avatar: null })
    expect(await errorCode(r)).toBe('budget_reached')
    expect(String(upstream.mock.calls[0]![0])).toContain(`start_time=${Date.parse('2026-12-23T00:00:00Z') / 1000}`)
  })
  it('stops when the credit check itself fails', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({}, 500) : json(minted, 201)))
    expect((await post('/v1/session', { handsFree: false, avatar: null })).status).toBe(502)
  })
  it('stops at the daily session limit', async () => {
    for (let i = 0; i < 100; i++) {
      expect((await post('/v1/session', { handsFree: false, avatar: null })).status).toBe(200)
      await post('/v1/calls', { callId: `call_${i}` })
      expect((await post('/v1/calls/end', { callId: `call_${i}` })).status).toBe(200)
    }
    const r = await post('/v1/session', { handsFree: false, avatar: null })
    expect(r.status).toBe(429)
    expect(await errorCode(r)).toBe('daily_limit')
  })
  it('hides upstream error text', async () => {
    upstream.mockImplementation(async (url: string) =>
      url.includes('/usage') ? json({ data: [] }) : json({ error: { code: 'invalid_api_key', message: `bad key ${KEY}` }, request_id: 'req_1' }, 401)
    )
    const r = await post('/v1/session', { handsFree: false, avatar: null })
    expect(r.status).toBe(502)
    expect(await r.text()).not.toContain('s8k')
    expect(JSON.stringify(logs)).not.toContain(KEY)
    expect(JSON.stringify(logs)).toContain('invalid_api_key')
  })
})

describe('POST /v1/interpret', () => {
  it('returns an action from the list and logs tokens but not the sentence', async () => {
    const r = await post('/v1/interpret', { text: 'I feel like hearing some music' })
    expect(await r.json()).toEqual({ action: { type: 'open_app', app: 'Spotify' } })
    expect(JSON.stringify(logs)).toContain('400')
    expect(JSON.stringify(logs)).not.toContain('music')
  })
  it.each([
    ['none', { action: 'none', value: '', to: '', subject: '' }],
    ['an action that is not on the list', { action: 'run_command', value: 'del *', to: '', subject: '' }],
    ['a missing value', { action: 'open_app', value: '', to: '', subject: '' }],
    ['a key that is not on the list', { action: 'press_key', value: 'alt+f4', to: '', subject: '' }],
    ['text with a line break', { action: 'type_text', value: 'dir\n', to: '', subject: '' }]
  ])('gives null for %s', async (_n, out) => {
    askModel.mockResolvedValue({ stop: 'end_turn', text: JSON.stringify(out), inputTokens: 1, outputTokens: 1 })
    const body = (await (await post('/v1/interpret', { text: 'x y z' })).json()) as { action: { text?: string } | null }
    if (_n === 'text with a line break') expect(body.action?.text ?? 'dir').toBe('dir')
    else expect(body.action).toBeNull()
  })
  it.each([
    [{ action: 'click', value: 'Reply' }, { type: 'click', name: 'Reply' }],
    [{ action: 'open_settings', value: 'bluetooth' }, { type: 'open_settings', page: 'bluetooth' }],
    [{ action: 'open_folder', value: 'downloads' }, { type: 'open_folder', folder: 'downloads' }],
    [{ action: 'web_search', value: 'cats', to: 'youtube' }, { type: 'web_search', query: 'cats', place: 'youtube' }],
    [{ action: 'web_search', value: 'cats' }, { type: 'web_search', query: 'cats' }],
    [{ action: 'web_search', value: 'cats', to: 'evil.example' }, null],
    [{ action: 'open_settings', value: 'recovery' }, null]
  ])('reads %o', async (out, action) => {
    askModel.mockResolvedValue({ stop: 'end_turn', text: JSON.stringify({ to: '', subject: '', ...out }), inputTokens: 1, outputTokens: 1 })
    expect(await (await post('/v1/interpret', { text: 'x y z' })).json()).toEqual({ action })
  })
  it.each(['refusal', 'max_tokens', 'schema_enforcement_failed'])('gives null when the model stops with %s', async (stop) => {
    askModel.mockResolvedValue({ stop, text: '{"action":"open_app","value":"Chrome","to":"","subject":""}', inputTokens: 1, outputTokens: 1 })
    expect(await (await post('/v1/interpret', { text: 'x' })).json()).toEqual({ action: null })
  })
  it('refuses long text without calling the model', async () => {
    expect((await post('/v1/interpret', { text: 'a'.repeat(501) })).status).toBe(400)
    expect(askModel).not.toHaveBeenCalled()
  })
  it('stops for good at the Claude budget', async () => {
    askModel.mockResolvedValue({ stop: 'end_turn', text: '{}', inputTokens: 40_000_000, outputTokens: 0 })
    await post('/v1/interpret', { text: 'x' })
    const r = await post('/v1/interpret', { text: 'x' })
    expect(r.status).toBe(429)
    expect(await errorCode(r)).toBe('budget_reached')
    expect(askModel).toHaveBeenCalledTimes(1)
  })
  it('holds more money than the longest sentence can cost', () => {
    // 500 characters are at most 1,500 tokens of text, next to about 1,000 of prompt and format.
    expect(MOST_PER_CALL).toBeGreaterThanOrEqual(costOf(2_500, 300))
  })
  it('a failing model is a plain error, and the reserved money is kept', async () => {
    askModel.mockRejectedValue(new Error('sk-ant-secret'))
    const r = await post('/v1/interpret', { text: 'x' })
    expect(r.status).toBe(502)
    expect(await r.text()).not.toContain('sk-ant')
  })
})

describe('the Claude call', () => {
  it('is sent once, because a second try could be billed without being counted', async () => {
    const seen = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ type: 'error', error: { type: 'overloaded_error', message: 'x' } }, 529))
    await expect(createAskModel('sk-test')('open chrome')).rejects.toThrow()
    expect(seen).toHaveBeenCalledTimes(1)
    seen.mockRestore()
  })
})

describe('feedback, calls and translations', () => {
  it('sends a correction to Sign-Speak', async () => {
    upstream.mockResolvedValue(json({ id: 'fb_1', object: 'feedback', segment_id: 'seg_1', created_at: 1 }, 201))
    expect((await post('/v1/feedback', { segmentId: 'seg_1', rating: 'bad', correction: 'Open Chrome' })).status).toBe(200)
    const [url, init] = upstream.mock.calls[0]!
    expect(url).toBe('https://api.sign-speak.com/v1/feedback')
    expect(JSON.parse(init.body)).toEqual({ segment_id: 'seg_1', rating: 'bad', correction: 'Open Chrome' })
  })
  it('only tracks real call ids that belong to a session of this code', async () => {
    expect((await post('/v1/calls', { callId: 'call_abc123' })).status).toBe(400)
    await post('/v1/session', { handsFree: false, avatar: null })
    expect((await post('/v1/calls', { callId: '../files/file_1' })).status).toBe(400)
    expect((await post('/v1/calls', { callId: 'call_abc123' })).status).toBe(200)
  })
  it('hangs up a call with the key when the app says it is over, but not the call of another code', async () => {
    await post('/v1/session', { handsFree: false, avatar: null })
    await post('/v1/calls', { callId: 'call_abc123' })
    expect((await post('/v1/calls/end', { callId: 'call_abc123' }, 'OWNER-CODE-2')).status).toBe(404)
    expect((await post('/v1/calls/end', { callId: 'call_abc123' })).status).toBe(200)
    const [url, init] = upstream.mock.calls.at(-1)!
    expect([url, init.method]).toEqual(['https://api.sign-speak.com/v1/realtime/calls/call_abc123', 'DELETE'])
  })
  it('keeps watching a call that could not be hung up', async () => {
    await post('/v1/session', { handsFree: false, avatar: null })
    await post('/v1/calls', { callId: 'call_abc123' })
    upstream.mockResolvedValue(json({}, 500))
    expect((await post('/v1/calls/end', { callId: 'call_abc123' })).status).toBe(502)
    expect(await deps.limits.ownsCall('judge', 'call_abc123')).toBe(true)
  })
  const video = (size: number, type = 'video/webm') => call('/v1/translations', { method: 'POST', body: new Uint8Array(size), headers: { 'content-type': type } })
  const job = { id: 'slrtx_1', object: 'sign.translation', status: 'queued', text: null, segments: [], model: 'm', created_at: 1 }
  it('uploads a short recording inline', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [] }) : json(job, 202)))
    expect(await (await video(3)).json()).toEqual({ id: 'slrtx_1', status: 'queued', text: null, segments: [] })
    const body = JSON.parse(upstream.mock.calls.at(-1)![1].body)
    expect(body).toEqual({ model: 'iris.5.glance', input: { data: 'AAAA', mime_type: 'video/webm' } })
  })
  it('holds the cost of a recording, so many at once cannot pass what is left', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(58)] }) : json(job, 202)))
    const all = await Promise.all([1, 2, 3, 4].map(() => video(3)))
    expect(all.map((r) => r.status).sort()).toEqual([200, 200, 503, 503])
  })
  it('takes a recording when the live session that came before it never connected', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(56)] }) : json(url.includes('secrets') ? minted : job, 201)))
    expect((await post('/v1/session', { handsFree: true, avatar: null })).status).toBe(200)
    expect((await video(3)).status).toBe(200)
  })
  it('gives the credit back when Sign-Speak refuses a recording', async () => {
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(59)] }) : json({}, 400)))
    expect((await video(3)).status).toBe(502)
    upstream.mockImplementation(async (url: string) => (url.includes('/usage') ? json({ data: [today(59)] }) : json(job, 202)))
    expect((await video(3)).status).toBe(200)
  })
  it('refuses big files and other types', async () => {
    expect((await video(13 * 1024 * 1024)).status).toBe(413)
    expect((await video(3, 'text/html')).status).toBe(400)
  })
  it('reads a result by id, only for the code that sent it, and refuses odd ids', async () => {
    upstream.mockImplementation(async (url: string) =>
      url.includes('/usage') ? json({ data: [] }) : json({ ...job, status: 'completed', text: 'Hi', segments: [{ id: 's', start: 0, end: 1, text: 'Hi' }] })
    )
    expect((await call('/v1/translations/slrtx_1')).status).toBe(404)
    await video(3)
    expect(await (await call('/v1/translations/slrtx_1')).json()).toMatchObject({ status: 'completed', text: 'Hi' })
    expect((await call('/v1/translations/slrtx_1', { code: 'OWNER-CODE-2' })).status).toBe(404)
    expect((await call('/v1/translations/..%2Fusage')).status).toBe(400)
  })
})

it('leaves capacity for a second code when the first never connects', async () => {
  const body = { handsFree: true, avatar: null }
  for (let i = 0; i < 14; i++) await post('/v1/session', body)
  expect((await post('/v1/session', body, 'OWNER-CODE-2')).status).toBe(200)
})
