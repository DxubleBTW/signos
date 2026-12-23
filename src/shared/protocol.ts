import { z } from 'zod'
import { ActionSchema } from './actions'
import { AVATARS } from './settings'

/** Requests and answers between the app and the SignOS server. The access code goes in `Authorization: Bearer`. */

export const SessionRequest = z.strictObject({
  handsFree: z.boolean(),
  avatar: z.enum(AVATARS).nullable()
})
export type SessionRequest = z.infer<typeof SessionRequest>

export const SessionResponse = z.object({
  clientSecret: z.string(),
  expiresAt: z.number(),
  iceServers: z.array(
    z.object({
      urls: z.union([z.string(), z.array(z.string())]),
      username: z.string().optional(),
      credential: z.string().optional()
    })
  ),
  maxSeconds: z.number(),
  /** Frames a second that Sign-Speak reads. The app counts missed frames with it, so both have to agree. */
  fps: z.number().int().positive().default(15),
  sessionsLeftToday: z.number()
})
export type SessionResponse = z.infer<typeof SessionResponse>

export const InterpretRequest = z.strictObject({ text: z.string().trim().min(1).max(500) })
export const InterpretResponse = z.object({ action: ActionSchema.nullable() })

export const FeedbackBody = z.strictObject({
  segmentId: z.string().min(1).max(200),
  rating: z.enum(['good', 'bad']),
  correction: z.string().trim().min(1).max(500).optional()
})

export const StatusResponse = z.object({ ok: z.literal(true), sessionsLeftToday: z.number() })

export const TranslationResponse = z.object({
  id: z.string(),
  status: z.enum(['queued', 'in_progress', 'completed', 'failed', 'canceled']),
  text: z.string().nullable(),
  segments: z.array(z.object({ id: z.string(), start: z.number(), end: z.number(), text: z.string() }))
})
export type TranslationResponse = z.infer<typeof TranslationResponse>

/** The only error shape the server sends. `code` is stable. */
export const ErrorResponse = z.object({ error: z.object({ code: z.string(), message: z.string() }) })
export type ServerErrorCode =
  | 'bad_code'
  | 'too_many_tries'
  | 'daily_limit'
  | 'budget_reached'
  | 'bad_request'
  | 'too_large'
  | 'upstream_error'
  | 'busy'
  | 'not_found'
