import type { z } from 'zod'
import type { Segment } from '@shared/media'
import { ErrorResponse, InterpretResponse, SessionResponse, StatusResponse, TranslationResponse, type ServerErrorCode } from '@shared/protocol'
import type { ControllerDeps } from './controller'
import { ServerError } from './serverError'

export interface ServerClientDeps {
  baseUrl: string
  code(): string | null
  fetch: typeof fetch
}

const TROUBLE = 'The SignOS server had a problem. Try again in a moment.'

export function createServerClient({ baseUrl, code, fetch }: ServerClientDeps) {
  async function call(path: string, init: { method: 'GET' | 'POST'; body?: string | ArrayBuffer; type?: string; code?: string; timeout?: number }): Promise<unknown> {
    const access = init.code ?? code()
    if (!access) throw new ServerError('bad_code', 'Add your access code in settings first.')
    let res: Response
    try {
      res = await fetch(`${baseUrl}${path}`, {
        method: init.method,
        headers: { authorization: `Bearer ${access}`, ...(init.body !== undefined && { 'content-type': init.type ?? 'application/json' }) },
        ...(init.body !== undefined && { body: init.body }),
        signal: AbortSignal.timeout(init.timeout ?? 12_000)
      })
    } catch {
      throw new ServerError('offline', 'SignOS could not reach its server. Check your internet connection.')
    }
    const body: unknown = await res.json().catch(() => null)
    if (res.ok) return body
    const refused = ErrorResponse.safeParse(body)
    throw refused.success ? new ServerError(refused.data.error.code as ServerErrorCode, refused.data.error.message) : new ServerError('upstream_error', TROUBLE)
  }
  function check<T>(schema: z.ZodType<T>, body: unknown): T {
    const parsed = schema.safeParse(body)
    if (!parsed.success) throw new ServerError('upstream_error', TROUBLE)
    return parsed.data
  }
  const post = (path: string, body: unknown) => call(path, { method: 'POST', body: JSON.stringify(body) })

  return {
    status: async (candidate?: string) => check(StatusResponse, await call('/v1/status', { method: 'GET', ...(candidate && { code: candidate }) })),
    session: async (req) => check(SessionResponse, await post('/v1/session', req)),
    registerCall: async (callId) => void (await post('/v1/calls', { callId })),
    endCall: async (callId) => void (await post('/v1/calls/end', { callId })),
    interpret: async (text) => check(InterpretResponse, await post('/v1/interpret', { text })).action,
    feedback: async (body) => void (await post('/v1/feedback', body)),
    async translate(data, mimeType): Promise<{ text: string; segments: Segment[] }> {
      let t = check(TranslationResponse, await call('/v1/translations', { method: 'POST', body: data, type: mimeType.split(';')[0]!, timeout: 30_000 }))
      for (let i = 0; i < 60 && (t.status === 'queued' || t.status === 'in_progress'); i++) {
        await new Promise((r) => setTimeout(r, 1000))
        t = check(TranslationResponse, await call(`/v1/translations/${encodeURIComponent(t.id)}`, { method: 'GET' }))
      }
      if (t.status !== 'completed') throw new ServerError('upstream_error', 'That recording could not be read. Sign it again.')
      return { text: t.text ?? '', segments: t.segments }
    }
  } satisfies ControllerDeps['server'] & { status(candidate?: string): Promise<unknown> }
}
