import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { FeedbackBody, InterpretRequest, SessionRequest, type ServerErrorCode } from '../../src/shared/protocol'
import { CLAUDE_BUDGET, costOf, MOST_PER_CALL, readModelAnswer, type AskModel } from './claude'
import type { Limit } from './ledger'

type Awaitable<T> = T | Promise<T>

/** The Ledger, directly in tests or through a Durable Object in production. */
export interface Limits {
  use(code: string, kind: string, limit: Limit): Awaitable<{ ok: boolean; left: number }>
  left(code: string, kind: string, limit: Limit): Awaitable<number>
  wrongCode(ip: string): Awaitable<boolean>
  blocked(ip: string): Awaitable<boolean>
  reserve(amount: number, cap: number): Awaitable<boolean>
  settle(reserved: number, actual: number): Awaitable<void>
  openSession(label: string, credits: number, left: number, until: number, most: number): Awaitable<boolean>
  holdRecording(label: string, id: string, credits: number, left: number, until: number): Awaitable<boolean>
  closeSession(label: string): Awaitable<void>
  dropRecording(id: string): Awaitable<void>
  trackCall(label: string, id: string, endAt: number): Awaitable<boolean>
  ownsCall(label: string, id: string): Awaitable<boolean>
  endCall(id: string): Awaitable<void>
  own(label: string, id: string): Awaitable<void>
  owns(label: string, id: string): Awaitable<boolean>
}

export interface AppDeps {
  signSpeakKey: string
  /** "label:CODE,label:CODE" */
  accessCodes: string
  fetch: typeof fetch
  askModel: AskModel
  limits: Limits
  log: (entry: Record<string, string | number | null>) => void
  now: () => number
  /** The most Sign-Speak credits this server may use in its whole life, counted from `totalSince`. */
  totalCredits: number
  totalSince: number
  /** Web addresses whose pages may call this server, comma separated. The app itself sends no origin and is not affected. */
  siteOrigins: string
}

export const API = 'https://api.sign-speak.com/v1'
export const MAX_SESSION_SECONDS = 600
/** Frames a second that Sign-Speak reads. On our clips, 30 took longer and read no better. */
export const READ_FPS = 15
/** 60 credits is $15 at 4 credits to the dollar. Covers every code together. */
const DAILY_CREDITS = 60
/**
 * Held for each open session: about ten minutes of ordinary use. Holding the worst case, 15, let two or three open
 * sessions lock everyone else out. `watchCalls` ends open calls when the credits are gone, so a session that uses more
 * can go over by about a minute of signing.
 */
const SESSION_CREDITS = 4
/** The client secret lasts one minute. After two without a call, nobody is coming. */
const UNUSED_SESSION_MS = 120_000
/** Enough for ten judges who share a code to start at once. */
const MOST_UNUSED = 10
/** A recording is at most 30 seconds. */
const RECORDING_CREDITS = 1
const RECORDING_MS = 120_000
const MAX_VIDEO_BYTES = 12 * 1024 * 1024

const LIMITS = {
  session: { perCode: 100, total: 160 },
  interpret: { perCode: 300, total: 1000 },
  feedback: { perCode: 60, total: 200 },
  translation: { perCode: 60, total: 150 },
  poll: { perCode: 3000, total: 6000 }
} satisfies Record<string, Limit>

const MESSAGES: Record<ServerErrorCode, [401 | 429 | 400 | 413 | 502 | 503 | 404, string]> = {
  bad_code: [401, 'That access code is not right.'],
  too_many_tries: [429, 'Too many wrong codes. Wait 15 minutes, then try again.'],
  daily_limit: [429, 'This access code has reached its limit for today.'],
  budget_reached: [429, 'The shared budget for this demo is used up for now. You can still type commands.'],
  bad_request: [400, 'The request was not valid.'],
  too_large: [413, 'The recording is too large.'],
  upstream_error: [502, 'The service did not answer correctly. Try again.'],
  busy: [503, 'The service is busy. Try again in a moment.'],
  not_found: [404, 'Not found.']
}

const UsageReport = z.object({ data: z.array(z.object({ start_time: z.number(), credits: z.number().optional() })) })

/** Asks Sign-Speak what was really used, and returns what is left. This holds even if an app misreports its use. */
export async function creditsLeft(
  report: (path: string, schema: typeof UsageReport) => Promise<z.infer<typeof UsageReport>>,
  { now, totalCredits, totalSince }: { now: number; totalCredits: number; totalSince: number }
): Promise<number> {
  const midnight = Math.floor(now / 86_400_000) * 86_400
  const { data } = await report(`/usage?start_time=${Math.min(midnight, Math.floor(totalSince / 1000))}&bucket=day`, UsageReport)
  const used = (from: number) => data.reduce((sum, d) => sum + (d.start_time >= from ? (d.credits ?? 0) : 0), 0)
  return Math.min(DAILY_CREDITS - used(midnight), totalCredits - used(0))
}

/** Ends a call with the key, which also works when the app is gone. A call that is already over counts as ended. */
export async function hangUp(send: typeof fetch, key: string, id: string): Promise<boolean> {
  const res = await send(`${API}/realtime/calls/${id}`, { method: 'DELETE', headers: { authorization: `Bearer ${key}` } }).catch(() => null)
  return res !== null && (res.ok || res.status === 404 || res.status === 410)
}

class Refused extends Error {
  constructor(public code: ServerErrorCode) {
    super(code)
  }
}

async function digest(s: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compares hashes, so timing says nothing about how much of a guess was right. */
async function findLabel(codes: string, given: string): Promise<string | null> {
  const want = await digest(given.trim().toUpperCase())
  let found: string | null = null
  for (const entry of codes.split(',')) {
    const at = entry.indexOf(':')
    const code = entry.slice(at + 1).trim().toUpperCase()
    if (at < 1 || code.length < 8) continue
    if ((await digest(code)) === want) found = entry.slice(0, at).trim()
  }
  return found
}

function base64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

const CallId = z.strictObject({ callId: z.string().regex(/^call_[A-Za-z0-9_-]{1,100}$/) })
const Minted = z.object({
  client_secret: z.object({ value: z.string(), expires_at: z.number() }),
  ice_servers: z.array(
    z.object({ urls: z.union([z.string(), z.array(z.string())]), username: z.string().optional(), credential: z.string().optional() })
  )
})
const Translation = z.object({
  id: z.string(),
  status: z.enum(['queued', 'in_progress', 'completed', 'failed', 'canceled']),
  text: z.string().nullish(),
  segments: z.array(z.object({ id: z.string(), start: z.number(), end: z.number(), text: z.string() })).nullish()
})

export function createApp(deps: AppDeps) {
  const app = new Hono<{ Variables: { label: string } }>()

  async function signSpeak<T>(path: string, schema: z.ZodType<T>, init?: { body?: unknown; beta?: string }): Promise<T> {
    let res: Response
    try {
      res = await deps.fetch(`${API}${path}`, {
        method: init?.body === undefined ? 'GET' : 'POST',
        headers: {
          authorization: `Bearer ${deps.signSpeakKey}`,
          'content-type': 'application/json',
          ...(init?.beta && { 'sign-speak-beta': init.beta })
        },
        ...(init?.body !== undefined && { body: JSON.stringify(init.body) }),
        signal: AbortSignal.timeout(20_000)
      })
    } catch {
      deps.log({ event: 'sign_speak_unreachable', path: path.split('?')[0]! })
      throw new Refused('upstream_error')
    }
    const body: unknown = await res.json().catch(() => null)
    if (!res.ok) {
      const e = body as { error?: { code?: string; param?: string }; request_id?: string } | null
      const code = e?.error?.code ?? 'unknown'
      deps.log({ event: 'sign_speak_error', path: path.split('?')[0]!, status: res.status, code, param: e?.error?.param ?? null, request: e?.request_id ?? null })
      if (code === 'insufficient_credits' || code === 'quota_exceeded') throw new Refused('budget_reached')
      if (res.status === 503 || code === 'rate_limited') throw new Refused('busy')
      throw new Refused('upstream_error')
    }
    const parsed = schema.safeParse(body)
    if (!parsed.success) {
      deps.log({ event: 'sign_speak_shape', path: path.split('?')[0]! })
      throw new Refused('upstream_error')
    }
    return parsed.data
  }

  async function take(c: Context<{ Variables: { label: string } }>, kind: keyof typeof LIMITS): Promise<number> {
    const r = await deps.limits.use(c.get('label'), kind, LIMITS[kind])
    if (!r.ok) throw new Refused('daily_limit')
    return r.left
  }

  const left = () => creditsLeft(signSpeak, { now: deps.now(), totalCredits: deps.totalCredits, totalSince: deps.totalSince })

  async function read<T>(c: Context, schema: z.ZodType<T>): Promise<T> {
    const parsed = schema.safeParse(await c.req.json().catch(() => undefined))
    if (!parsed.success) throw new Refused('bad_request')
    return parsed.data
  }

  app.onError((err, c) => {
    const code: ServerErrorCode = err instanceof Refused ? err.code : 'upstream_error'
    if (!(err instanceof Refused)) deps.log({ event: 'server_error', name: err.name })
    const [status, message] = MESSAGES[code]
    return c.json({ error: { code, message } }, status)
  })
  app.notFound((c) => c.json({ error: { code: 'not_found', message: MESSAGES.not_found[1] } }, 404))
  app.get('/', (c) => c.text('SignOS server'))

  // Before the access code, because a browser asks first without one.
  const origins = new Set(deps.siteOrigins.split(',').map((o) => o.trim()).filter((o) => /^https?:\/\/[^*]+$/.test(o)))
  app.use('/v1/*', async (c, next) => {
    const origin = c.req.header('origin')
    const known = origin !== undefined && origins.has(origin)
    if (known) {
      c.header('access-control-allow-origin', origin)
      c.header('vary', 'Origin')
    }
    if (c.req.method !== 'OPTIONS') return next()
    if (!known) return c.body(null, 403)
    c.header('access-control-allow-methods', 'GET, POST')
    c.header('access-control-allow-headers', 'authorization, content-type')
    c.header('access-control-max-age', '600')
    return c.body(null, 204)
  })

  app.use('/v1/*', async (c, next) => {
    const ip = c.req.header('cf-connecting-ip') ?? 'unknown'
    if (await deps.limits.blocked(ip)) throw new Refused('too_many_tries')
    const given = /^Bearer (.{1,100})$/.exec(c.req.header('authorization') ?? '')?.[1]
    const label = given ? await findLabel(deps.accessCodes, given) : null
    if (!label) {
      if (given && (await deps.limits.wrongCode(ip))) throw new Refused('too_many_tries')
      throw new Refused('bad_code')
    }
    c.set('label', label)
    c.header('cache-control', 'no-store')
    await next()
  })

  const small = bodyLimit({ maxSize: 8 * 1024, onError: () => { throw new Refused('too_large') } })
  const large = bodyLimit({ maxSize: MAX_VIDEO_BYTES, onError: () => { throw new Refused('too_large') } })

  app.get('/v1/status', async (c) =>
    c.json({ ok: true, sessionsLeftToday: await deps.limits.left(c.get('label'), 'session', LIMITS.session) })
  )

  app.post('/v1/session', small, async (c) => {
    const { handsFree, avatar } = await read(c, SessionRequest)
    const label = c.get('label')
    const credits = await left()
    if (credits < SESSION_CREDITS) throw new Refused('budget_reached')
    const sessionsLeftToday = await take(c, 'session')
    // There is enough, but other sessions hold it for now.
    if (!(await deps.limits.openSession(label, SESSION_CREDITS, credits, deps.now() + UNUSED_SESSION_MS, MOST_UNUSED))) throw new Refused('busy')
    const minted = await signSpeak('/realtime/client_secrets', Minted, {
      ...(handsFree && { beta: 'sign-activity-detection' }),
      body: {
        expires_after_seconds: 60,
        session: {
          modalities: avatar ? ['slr', 'slg'] : ['slr'],
          slr: {
            model: 'iris.5.glance',
            fps: READ_FPS,
            interim: { model: 'iris.5.glimpse', rate_hz: 3 },
            // The app sends slr.start and slr.stop, so it can end a sentence that is not reported as finished.
            ...(handsFree && { sign_activity_detection: { enabled: true, autotrigger: false } })
          },
          ...(avatar && { slg: { avatar, quality: 'fast', background: 'solid', background_color: '#FFFFFF' } })
        }
      }
    }).catch(async (e: unknown) => {
      await deps.limits.closeSession(label)
      throw e
    })
    deps.log({ event: 'session', code: c.get('label'), left: sessionsLeftToday })
    return c.json({
      clientSecret: minted.client_secret.value,
      expiresAt: minted.client_secret.expires_at,
      iceServers: minted.ice_servers,
      maxSeconds: MAX_SESSION_SECONDS,
      fps: READ_FPS,
      sessionsLeftToday
    })
  })

  app.post('/v1/calls', small, async (c) => {
    const { callId } = await read(c, CallId)
    if (!(await deps.limits.trackCall(c.get('label'), callId, deps.now() + MAX_SESSION_SECONDS * 1000))) throw new Refused('bad_request')
    return c.json({ ok: true })
  })
  app.post('/v1/calls/end', small, async (c) => {
    const { callId } = await read(c, CallId)
    if (!(await deps.limits.ownsCall(c.get('label'), callId))) throw new Refused('not_found')
    if (!(await hangUp(deps.fetch, deps.signSpeakKey, callId))) throw new Refused('upstream_error')
    await deps.limits.endCall(callId)
    return c.json({ ok: true })
  })

  app.post('/v1/interpret', small, async (c) => {
    const { text } = await read(c, InterpretRequest)
    await take(c, 'interpret')
    if (!(await deps.limits.reserve(MOST_PER_CALL, CLAUDE_BUDGET))) throw new Refused('budget_reached')
    let answer
    try {
      answer = await deps.askModel(text)
    } catch (e) {
      // The money stays reserved, because the call may have been billed.
      deps.log({ event: 'claude_error', status: (e as { status?: number }).status ?? null })
      throw new Refused('upstream_error')
    }
    const cost = costOf(answer.inputTokens, answer.outputTokens)
    await deps.limits.settle(MOST_PER_CALL, cost)
    deps.log({ event: 'claude', code: c.get('label'), input: answer.inputTokens, output: answer.outputTokens, microdollars: cost, stop: answer.stop })
    return c.json({ action: readModelAnswer(answer) })
  })

  app.post('/v1/feedback', small, async (c) => {
    const { segmentId, rating, correction } = await read(c, FeedbackBody)
    await take(c, 'feedback')
    await signSpeak('/feedback', z.object({ id: z.string() }), { body: { segment_id: segmentId, rating, ...(correction && { correction }) } })
    return c.json({ ok: true })
  })

  const present = (t: z.infer<typeof Translation>) => ({ id: t.id, status: t.status, text: t.text ?? null, segments: t.segments ?? [] })

  app.post('/v1/translations', large, async (c) => {
    const mime = (c.req.header('content-type') ?? '').split(';')[0]!.trim()
    if (mime !== 'video/webm' && mime !== 'video/mp4') throw new Refused('bad_request')
    const bytes = new Uint8Array(await c.req.arrayBuffer())
    if (bytes.length === 0) throw new Refused('bad_request')
    if (bytes.length > MAX_VIDEO_BYTES) throw new Refused('too_large')
    const credits = await left()
    if (credits < RECORDING_CREDITS) throw new Refused('budget_reached')
    await take(c, 'translation')
    const hold = crypto.randomUUID()
    if (!(await deps.limits.holdRecording(c.get('label'), hold, RECORDING_CREDITS, credits, deps.now() + RECORDING_MS))) throw new Refused('busy')
    const job = await signSpeak('/sign/translations', Translation, { body: { model: 'iris.5.glance', input: { data: base64(bytes), mime_type: mime } } }).catch(async (e: unknown) => {
      await deps.limits.dropRecording(hold)
      throw e
    })
    await deps.limits.own(c.get('label'), job.id)
    return c.json(present(job))
  })

  app.get('/v1/translations/:id', async (c) => {
    const id = c.req.param('id')
    if (!/^slrtx_[A-Za-z0-9_-]{1,100}$/.test(id)) throw new Refused('bad_request')
    if (!(await deps.limits.owns(c.get('label'), id))) throw new Refused('not_found')
    await take(c, 'poll')
    return c.json(present(await signSpeak(`/sign/translations/${id}`, Translation)))
  })

  return app
}
