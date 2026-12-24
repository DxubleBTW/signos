import { z } from 'zod'
import type { HandPoints, MediaEvent } from '@shared/media'

/** What our own pages may send to the main process. They read words from the internet, so nothing is taken on trust. */

export const OfferId = z.number().int()

const id = z.string().max(200)
const words = z.string().max(20_000)
const arrayBuffer = z.custom<ArrayBuffer>((v) => Object.prototype.toString.call(v) === '[object ArrayBuffer]', 'not a file')

const point = z.object({ x: z.number(), y: z.number() })
/** At 20 pictures a second, this is more than a minute. */
export const HandsSchema: z.ZodType<HandPoints[]> = z.array(z.array(z.array(point).max(21)).max(2)).max(1500)

export const MediaEventSchema: z.ZodType<MediaEvent> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('call_opened'), callId: id }),
  z.object({ type: z.literal('waiting'), position: z.number().nullable() }),
  z.object({ type: z.literal('admitted') }),
  z.object({ type: z.literal('signing_started') }),
  z.object({ type: z.literal('signing_stopped'), hands: HandsSchema.optional() }),
  z.object({ type: z.literal('signing_refused') }),
  z.object({ type: z.literal('partial'), itemId: id, text: words }),
  z.object({
    type: z.literal('final'),
    itemId: id,
    text: words,
    segments: z.array(z.object({ id, text: words, start: z.number(), end: z.number() })).max(1000),
    confidence: z.number().nullable(),
    delayMs: z.number().nullable()
  }),
  z.object({ type: z.literal('avatar'), signing: z.boolean() }),
  z.object({ type: z.literal('usage'), inputSeconds: z.number() }),
  z.object({ type: z.literal('recorder_ready') }),
  z.object({ type: z.literal('recorded'), mimeType: z.string().max(100), data: arrayBuffer }),
  z.object({ type: z.literal('source'), source: z.enum(['camera', 'clip']), ended: z.boolean() }),
  z.object({ type: z.literal('error'), code: id, fatal: z.boolean() }),
  z.object({ type: z.literal('ended'), reason: id })
])
