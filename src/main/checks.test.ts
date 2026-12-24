import { expect, it } from 'vitest'
import type { MediaEvent } from '@shared/media'
import { MediaEventSchema, OfferId } from './checks'

const good: MediaEvent[] = [
  { type: 'call_opened', callId: 'call_1' },
  { type: 'waiting', position: null },
  { type: 'admitted' },
  { type: 'signing_started' },
  { type: 'signing_stopped' },
  { type: 'signing_stopped', hands: [[], [[{ x: 0.5, y: 0.5 }]]] },
  { type: 'signing_refused' },
  { type: 'partial', itemId: 'i', text: 'Open' },
  { type: 'final', itemId: 'i', text: 'Open Chrome.', segments: [{ id: 's', text: 'Open Chrome.', start: 0, end: 1.5 }], confidence: 0.6, delayMs: 900.5 },
  { type: 'avatar', signing: true },
  { type: 'usage', inputSeconds: 3.3 },
  { type: 'recorder_ready' },
  { type: 'recorded', mimeType: 'video/webm', data: new ArrayBuffer(4) },
  { type: 'source', source: 'clip', ended: true },
  { type: 'error', code: 'camera_denied', fatal: true },
  { type: 'ended', reason: 'hung_up' }
]
it.each(good)('lets $type through unchanged', (e) => expect(MediaEventSchema.parse(e)).toEqual(e))

it.each([
  null,
  'final',
  {},
  { type: 'run', command: 'x' },
  { type: 'final', itemId: 'i', text: 5, segments: [], confidence: null, delayMs: null },
  { type: 'final', itemId: 'i', text: 'x', segments: [{ id: 1 }], confidence: null, delayMs: null },
  { type: 'final', itemId: 'i', text: 'x'.repeat(20_001), segments: [], confidence: null, delayMs: null },
  { type: 'call_opened', callId: { toString: 'x' } },
  { type: 'recorded', mimeType: 'video/webm', data: 'text' },
  { type: 'error', code: 'x' },
  { type: 'signing_stopped', hands: [[[{ x: '0', y: 0 }]]] },
  { type: 'signing_stopped', hands: Array.from({ length: 1501 }, () => []) }
])('refuses %j', (e) => expect(MediaEventSchema.safeParse(e).success).toBe(false))

it.each([undefined, null, '1', 1.5, Number.NaN])('an answer without a proper offer number is refused: %s', (id) => expect(OfferId.safeParse(id).success).toBe(false))
