import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import type { MediaCommand, MediaEvent } from '@shared/media'
import type { HandFrame } from './hands'
import { sharpFromTheStart, startMedia, type MediaEnv, type VideoSource } from './session'

const API = 'https://api.sign-speak.com/v1/realtime/calls'
type Sent = { type: string; event_id: string; text?: string; preroll_frames?: number }

class FakeChannel {
  readyState = 'connecting'
  sent: Sent[] = []
  onopen: (() => void) | null = null
  onclose: (() => void) | null = null
  onmessage: ((e: { data: string }) => void) | null = null
  send(s: string) {
    this.sent.push(JSON.parse(s))
  }
  close() {}
}
class FakePeer {
  static last: FakePeer
  order: string[] = []
  channel = new FakeChannel()
  connectionState = 'new'
  localDescription = { sdp: 'offer-sdp' }
  remote: unknown = null
  closed = false
  onicecandidate: ((e: { candidate: unknown }) => void) | null = null
  ontrack: ((e: { track: { kind: string }; streams: unknown[] }) => void) | null = null
  onconnectionstatechange: (() => void) | null = null
  constructor(public config: unknown) {
    FakePeer.last = this
  }
  createDataChannel(name: string) {
    this.order.push(`channel ${name}`)
    return this.channel
  }
  bitrate: number | undefined
  addTransceiver(t: unknown) {
    this.order.push(typeof t === 'string' ? t : 'camera')
    return {
      sender: {
        getParameters: () => ({ encodings: [{}] }),
        setParameters: async (p: { encodings: { maxBitrate?: number }[] }) => void (this.bitrate = p.encodings[0]!.maxBitrate)
      }
    }
  }
  getTransceivers() {
    return [
      { mid: '0', receiver: { track: { kind: 'audio' } } },
      { mid: '1', receiver: { track: { kind: 'video' } } }
    ]
  }
  async createOffer() {
    return {}
  }
  async setLocalDescription() {}
  async setRemoteDescription(d: unknown) {
    this.remote = d
  }
  close() {
    this.closed = true
  }
}

let events: MediaEvent[]
let command: (c: MediaCommand) => void
let source: VideoSource & { play: Mock<VideoSource['play']>; stop: Mock<VideoSource['stop']> }
let env: MediaEnv
let calls: { url: string; method: string; body: string | undefined; headers: Record<string, string> }[]
let respond: (method: string) => Response
let shown: Record<string, unknown>
let hands: ((h: HandFrame) => void) | null
const settle = () => vi.advanceTimersByTimeAsync(0)
const connect: MediaCommand = { type: 'connect', clientSecret: 's8k_cs_1', iceServers: [{ urls: 'stun:x' }], cameraId: null, clipUrl: null, handsFree: true, fps: 15 }
const server = (e: Record<string, unknown>) => FakePeer.last.channel.onmessage!({ data: JSON.stringify(e) })
const types = () => events.map((e) => e.type)

beforeEach(() => {
  vi.useFakeTimers()
  events = []
  calls = []
  shown = {}
  hands = null
  source = { stream: { getVideoTracks: () => [{ kind: 'video' }] } as never, play: vi.fn<VideoSource['play']>(), stop: vi.fn<VideoSource['stop']>(), swap: vi.fn(async () => undefined) }
  respond = (method) => (method === 'POST' ? new Response('answer-sdp', { status: 201, headers: { location: '/v1/realtime/calls/call_7' } }) : new Response(null, { status: 204 }))
  env = {
    Peer: FakePeer as never,
    fetch: async (url, init) => {
      calls.push({ url: String(url), method: init?.method ?? 'GET', body: init?.body as string, headers: init?.headers as Record<string, string> })
      return respond(init?.method ?? 'GET')
    },
    openCamera: vi.fn(async () => source),
    openClip: vi.fn(async () => source),
    record: vi.fn(),
    show: (name, stream) => void (shown[name] = stream),
    watchHands: (_stream, cb) => ((hands = cb), () => void (hands = null)),
    now: () => Date.now()
  }
  startMedia({ onCommand: (cb) => ((command = cb), () => undefined), emit: (e) => events.push(e) }, env)
})
afterEach(() => vi.useRealTimers())

async function live(c = connect) {
  command(c)
  await settle()
  FakePeer.last.channel.readyState = 'open'
  server({ type: 'session.admitted' })
}

describe('opening a call', () => {
  it('puts audio before the camera and sends the offer with the client secret', async () => {
    command(connect)
    await settle()
    expect(FakePeer.last.order).toEqual(['channel sign-speak-events', 'audio', 'camera'])
    expect(FakePeer.last.config).toEqual({ iceServers: [{ urls: 'stun:x' }] })
    expect(calls[0]).toMatchObject({ url: API, method: 'POST', body: 'offer-sdp', headers: { authorization: 'Bearer s8k_cs_1', 'content-type': 'application/sdp' } })
    expect(FakePeer.last.remote).toEqual({ type: 'answer', sdp: 'answer-sdp' })
    expect(events).toContainEqual({ type: 'call_opened', callId: 'call_7' })
  })
  it('sends candidates that were found before and after the answer', async () => {
    command(connect)
    FakePeer.last?.onicecandidate?.({ candidate: { sdpMid: '0', candidate: 'candidate:1 udp' } })
    await settle()
    FakePeer.last.onicecandidate!({ candidate: { sdpMid: '1', candidate: 'candidate:2 udp' } })
    FakePeer.last.onicecandidate!({ candidate: null })
    await settle()
    const patches = calls.filter((c) => c.method === 'PATCH')
    expect(patches.every((p) => p.url === `${API}/call_7`)).toBe(true)
    expect(patches.map((p) => p.body).join('')).toContain('m=video 9 UDP/TLS/RTP/SAVPF 0\r\na=mid:1\r\na=candidate:2 udp\r\n')
    expect(patches.at(-1)!.body).toMatch(/a=end-of-candidates\r\n$/)
  })
  it('sends at most 64 candidates in one request, in order, with the end mark last', async () => {
    let answer: (r: Response) => void = () => undefined
    const quick = env.fetch
    env.fetch = (url, init) => (init?.method === 'POST' ? new Promise((r) => (answer = r)) : quick(url, init))
    command(connect)
    await settle()
    for (let i = 0; i < 70; i++) FakePeer.last.onicecandidate!({ candidate: { sdpMid: String(i % 3), candidate: `candidate:${i} udp` } })
    FakePeer.last.onicecandidate!({ candidate: null })
    answer(respond('POST'))
    await settle()
    const patches = calls.filter((c) => c.method === 'PATCH').map((c) => c.body!)
    const count = (b: string) => b.match(/a=candidate/g)?.length ?? 0
    expect(Math.max(...patches.map(count))).toBeLessThanOrEqual(64)
    expect(patches.reduce((n, b) => n + count(b), 0)).toBe(70)
    expect(patches.join('').indexOf('end-of-candidates')).toBeGreaterThan(patches.join('').lastIndexOf('a=candidate'))
    expect(patches.every((b) => !count(b) || b.startsWith('m='))).toBe(true)
  })
  it('passes on the reason when the call is refused', async () => {
    respond = () => Response.json({ error: { code: 'overloaded', message: 'x' } }, { status: 503 })
    command(connect)
    await settle()
    expect(events).toContainEqual({ type: 'error', code: 'overloaded', fatal: true })
    expect(source.stop).toHaveBeenCalled()
    expect(FakePeer.last.closed).toBe(true)
  })
  it('names camera problems', async () => {
    env.openCamera = async () => Promise.reject(new DOMException('no', 'NotAllowedError'))
    command(connect)
    await settle()
    expect(events).toEqual([{ type: 'error', code: 'camera_denied', fatal: true }])
  })
  it('a call answered after the user stopped is hung up', async () => {
    command(connect)
    command({ type: 'disconnect' })
    await settle()
    expect(types()).not.toContain('call_opened')
    expect(calls.filter((c) => c.method === 'POST').length === 0 || calls.some((c) => c.method === 'DELETE')).toBe(true)
    expect(source.stop).toHaveBeenCalled()
  })
  it('stops trying after 20 seconds without an answer', async () => {
    env.fetch = () => new Promise(() => undefined)
    command(connect)
    await vi.advanceTimersByTimeAsync(20_001)
    expect(events).toContainEqual({ type: 'error', code: 'connect_failed', fatal: true })
  })
})

it('asks for a sharp picture from the first second', async () => {
  command(connect)
  await settle()
  expect(FakePeer.last.bitrate).toBe(2_500_000)
  const answer = ['v=0', 'm=audio 9 X 111', 'a=rtpmap:111 opus/48000/2', 'a=fmtp:111 minptime=10', 'm=video 9 X 96 97 98', 'a=rtpmap:96 VP8/90000', 'a=rtpmap:97 rtx/90000', 'a=fmtp:97 apt=96', 'a=rtpmap:98 H264/90000', 'a=fmtp:98 packetization-mode=1', ''].join('\r\n')
  const out = sharpFromTheStart(answer).split('\r\n')
  expect(out).toContain('a=fmtp:96 x-google-start-bitrate=1500;x-google-min-bitrate=600')
  expect(out).toContain('a=fmtp:98 packetization-mode=1;x-google-start-bitrate=1500;x-google-min-bitrate=600')
  expect(out).toContain('a=fmtp:97 apt=96')
  expect(out).toContain('a=fmtp:111 minptime=10')
  expect(out.at(-1)).toBe('')
})

describe('during a call', () => {
  it('reports the waiting room and admission', async () => {
    command(connect)
    await settle()
    server({ type: 'session.waiting', queue_position: 2 })
    server({ type: 'session.admitted' })
    expect(events.slice(-2)).toEqual([{ type: 'waiting', position: 2 }, { type: 'admitted' }])
  })
  it('hands-free: signing, words, then the final text with its delay', async () => {
    await live()
    events.length = 0
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    server({ type: 'slr.started' })
    server({ type: 'slr.transcript.delta', item_id: 'i1', text: 'Open' })
    server({ type: 'sign_activity_detection.activity', state: 'idle' })
    server({ type: 'slr.stopped' })
    await vi.advanceTimersByTimeAsync(700)
    server({ type: 'slr.transcript.done', item_id: 'i1', text: 'Open Chrome.', confidence: 0.6, segments: [{ id: 's', start: 0, end: 1, text: 'Open Chrome.' }] })
    expect(events).toEqual([
      { type: 'signing_started' },
      { type: 'partial', itemId: 'i1', text: 'Open' },
      { type: 'signing_stopped' },
      { type: 'final', itemId: 'i1', text: 'Open Chrome.', segments: [{ id: 's', start: 0, end: 1, text: 'Open Chrome.' }], confidence: 0.6, delayMs: 700 }
    ])
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
    expect(FakePeer.last.channel.sent[0]!.preroll_frames).toBeGreaterThan(0)
  })
  it('hands-free: ends the sentence itself when the hands go down and Sign-Speak keeps reading', async () => {
    await live()
    const move = async (h: Partial<HandFrame>, ms: number) => {
      for (let t = 0; t < ms; t += 50) {
        hands!({ seen: 2, motion: 1, hands: [], ...h })
        await vi.advanceTimersByTimeAsync(50)
      }
    }
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    await move({}, 2000)
    await move({ seen: 0, motion: 0 }, 3000)
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
    expect(types().slice(-2)).toEqual(['signing_started', 'signing_stopped'])
    server({ type: 'slr.transcript.delta', item_id: 'i1', text: 'late' })
    await move({}, 1000)
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop', 'slr.start'])
  })
  it.each([15, 30])('hands-free: asks for the video from the moment the hands started to move, at %i frames a second', async (fps) => {
    await live({ ...connect, fps })
    for (let t = 0; t < 2000; t += 50) {
      hands!({ seen: 1, motion: 3, hands: [] })
      await vi.advanceTimersByTimeAsync(50)
    }
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    const frames = FakePeer.last.channel.sent[0]!.preroll_frames!
    expect(frames).toBeGreaterThanOrEqual(2 * fps)
    expect(frames).toBeLessThanOrEqual(2.6 * fps)
  })
  it('hands-free: the end of a test clip ends the sentence', async () => {
    await live({ ...connect, clipUrl: 'signos-clip://a' })
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    source.play.mock.calls[0]![0].onEnd()
    await vi.advanceTimersByTimeAsync(300)
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
  })
  it('hands-free: a sentence that could not be started is not reported as one', async () => {
    await live()
    events.length = 0
    FakePeer.last.channel.readyState = 'closing'
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    server({ type: 'sign_activity_detection.activity', state: 'idle' })
    expect(events).toEqual([])
  })
  it('hands-free: a refused start says so, and the end is not reported twice', async () => {
    await live()
    events.length = 0
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    const [start] = FakePeer.last.channel.sent
    server({ type: 'error', fatal: false, client_event_id: start!.event_id, error: { code: 'invalid_parameter' } })
    expect(types()).toEqual(['signing_started', 'error', 'signing_refused'])
    server({ type: 'sign_activity_detection.activity', state: 'idle' })
    expect(types()).toHaveLength(3)
  })
  it('hands-free: hands over how the hands moved in the sentence, with its start and without what came before', async () => {
    await live()
    const at = (x: number): HandFrame => ({ seen: 1, motion: 3, hands: [Array.from({ length: 21 }, () => ({ x, y: 0.5 }))] })
    const show = async (from: number, frames: number) => {
      for (let i = 0; i < frames; i++) {
        hands!(at((from + i) / 1000))
        await vi.advanceTimersByTimeAsync(50)
      }
    }
    await show(0, 5)
    await vi.advanceTimersByTimeAsync(4000)
    await show(100, 10)
    server({ type: 'sign_activity_detection.activity', state: 'signing' })
    await show(200, 20)
    server({ type: 'sign_activity_detection.activity', state: 'idle' })
    await vi.advanceTimersByTimeAsync(3000)
    const stopped = events.find((e) => e.type === 'signing_stopped') as Extract<MediaEvent, { type: 'signing_stopped' }>
    expect(stopped.hands!.map((f) => Math.round(f[0]![0]!.x * 1000)).slice(0, 1)).toEqual([100])
    expect(stopped.hands).toHaveLength(30)
  })
  it('by hand: hands over the moves between Start and End', async () => {
    await live({ ...connect, handsFree: false })
    hands!({ seen: 0, motion: 0, hands: [] })
    await vi.advanceTimersByTimeAsync(50)
    command({ type: 'start_sentence' })
    server({ type: 'slr.started' })
    for (let i = 0; i < 8; i++) {
      hands!({ seen: 1, motion: 1, hands: [Array.from({ length: 21 }, () => ({ x: 0.123456, y: 0.5 }))] })
      await vi.advanceTimersByTimeAsync(50)
    }
    command({ type: 'end_sentence' })
    server({ type: 'slr.stopped' })
    const stopped = events.find((e) => e.type === 'signing_stopped') as Extract<MediaEvent, { type: 'signing_stopped' }>
    expect(stopped.hands).toHaveLength(8)
    // Short numbers: this crosses to the main process.
    expect(stopped.hands![0]![0]![0]).toEqual({ x: 0.123, y: 0.5 })
  })
  it('stops watching the hands when the call ends', async () => {
    await live()
    expect(hands).not.toBeNull()
    command({ type: 'disconnect' })
    expect(hands).toBeNull()
  })
  it('by hand: a sentence left open is ended after a minute, and hands do not end it', async () => {
    await live({ ...connect, handsFree: false })
    command({ type: 'start_sentence' })
    server({ type: 'sign_activity_detection.activity', state: 'idle' })
    hands!({ seen: 1, motion: 1, hands: [] })
    await vi.advanceTimersByTimeAsync(59_000)
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start'])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
  })
  it('by hand: start and stop are sent with unique ids', async () => {
    await live({ ...connect, handsFree: false })
    command({ type: 'start_sentence' })
    server({ type: 'slr.started' })
    command({ type: 'end_sentence' })
    server({ type: 'slr.stopped' })
    const sent = FakePeer.last.channel.sent
    expect(sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
    expect(new Set(sent.map((s) => s.event_id)).size).toBe(2)
    expect(types().slice(-2)).toEqual(['signing_started', 'signing_stopped'])
  })
  it('by hand: late words of one sentence do not end the next one', async () => {
    await live({ ...connect, handsFree: false })
    events.length = 0
    command({ type: 'start_sentence' })
    server({ type: 'slr.started' })
    command({ type: 'end_sentence' })
    server({ type: 'slr.stopped' })
    command({ type: 'start_sentence' })
    server({ type: 'slr.started' })
    server({ type: 'slr.transcript.done', item_id: 'i1', text: 'Yes.', segments: [] })
    expect(types()).toEqual(['signing_started', 'signing_stopped', 'signing_started', 'final'])
  })
  it('by hand: a second press on Start changes nothing', async () => {
    await live({ ...connect, handsFree: false })
    command({ type: 'start_sentence' })
    command({ type: 'start_sentence' })
    server({ type: 'slr.started' })
    command({ type: 'start_sentence' })
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start'])
    command({ type: 'end_sentence' })
    command({ type: 'start_sentence' })
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop', 'slr.start'])
  })
  it('by hand: Start works again after it was refused', async () => {
    await live({ ...connect, handsFree: false })
    events.length = 0
    command({ type: 'start_sentence' })
    server({ type: 'error', fatal: false, client_event_id: FakePeer.last.channel.sent[0]!.event_id, error: { code: 'invalid_parameter' } })
    expect(types()).toEqual(['error'])
    command({ type: 'start_sentence' })
    expect(FakePeer.last.channel.sent).toHaveLength(2)
  })
  it('plays a clip only once the call is live, and marks sentences itself when not hands-free', async () => {
    command({ ...connect, handsFree: false, clipUrl: 'signos-clip://a' })
    await settle()
    expect(source.play).not.toHaveBeenCalled()
    FakePeer.last.channel.readyState = 'open'
    server({ type: 'session.admitted' })
    expect(source.play).toHaveBeenCalledTimes(1)
    const { onStart, onEnd } = source.play.mock.calls[0]![0]
    onStart()
    onEnd()
    expect(FakePeer.last.channel.sent.map((s) => s.type)).toEqual(['slr.start', 'slr.stop'])
    expect(events.at(-1)).toEqual({ type: 'source', source: 'clip', ended: true })
  })
  it('swaps to another clip in the same call', async () => {
    await live({ ...connect, clipUrl: 'signos-clip://a' })
    command({ type: 'play_clip', clipUrl: 'signos-clip://b' })
    await settle()
    expect(source.swap).toHaveBeenCalledWith('signos-clip://b')
    expect(source.play).toHaveBeenCalledTimes(2)
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })
  it('the avatar signs, and a new text replaces the old one', async () => {
    await live()
    command({ type: 'sign', text: 'Open Chrome?' })
    server({ type: 'slg.render.started', item_id: 'r1' })
    command({ type: 'sign', text: 'Close Notepad?' })
    server({ type: 'slg.render.done', item_id: 'r1' })
    expect(FakePeer.last.channel.sent.map((s) => [s.type, s.text])).toEqual([
      ['slg.render', 'Open Chrome?'],
      ['slg.cancel', undefined],
      ['slg.render', 'Close Notepad?']
    ])
    expect(events.filter((e) => e.type === 'avatar')).toEqual([{ type: 'avatar', signing: true }, { type: 'avatar', signing: false }])
  })
  it('shows the avatar track', async () => {
    await live()
    const stream = { id: 'avatar' }
    FakePeer.last.ontrack!({ track: { kind: 'video' }, streams: [stream] })
    expect(shown.avatar).toBe(stream)
  })
  it('ignores junk and unknown events', async () => {
    await live()
    const before = events.length
    FakePeer.last.channel.onmessage!({ data: 'not json' })
    FakePeer.last.channel.onmessage!({ data: 'null' })
    server({ type: 'something.new' })
    server({ type: 'slr.transcript.done' })
    expect(events.length).toBe(before)
  })
  it('passes on errors and frees everything on a fatal one', async () => {
    await live()
    server({ type: 'error', fatal: false, error: { code: 'invalid_parameter' } })
    expect(source.stop).not.toHaveBeenCalled()
    server({ type: 'error', fatal: true, error: { code: 'quota_exceeded' } })
    server({ type: 'session.ended', reason: 'quota_exceeded' })
    expect(events.filter((e) => e.type === 'error' || e.type === 'ended')).toEqual([
      { type: 'error', code: 'invalid_parameter', fatal: false },
      { type: 'error', code: 'quota_exceeded', fatal: true }
    ])
    expect(source.stop).toHaveBeenCalled()
  })
  it('a short drop is forgiven, a long one ends the call', async () => {
    await live()
    const pc = FakePeer.last
    pc.connectionState = 'disconnected'
    pc.onconnectionstatechange!()
    await vi.advanceTimersByTimeAsync(3000)
    pc.connectionState = 'connected'
    pc.onconnectionstatechange!()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(types()).not.toContain('error')
    pc.connectionState = 'failed'
    pc.onconnectionstatechange!()
    expect(events.at(-1)).toEqual({ type: 'error', code: 'connection_lost', fatal: true })
  })
  it('hangs up when the user stops, and stays silent afterwards', async () => {
    await live()
    const pc = FakePeer.last
    command({ type: 'disconnect' })
    await settle()
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: `${API}/call_7` })
    expect(shown).toEqual({ camera: null, avatar: null })
    const n = events.length
    pc.channel.onclose?.()
    pc.channel.onmessage?.({ data: JSON.stringify({ type: 'slr.transcript.done', item_id: 'x', text: 'late', segments: [] }) })
    expect(events.length).toBe(n)
  })
})

describe('recording instead', () => {
  it('records one sentence and hands over the file', async () => {
    const stop = vi.fn(async () => ({ mimeType: 'video/webm', data: new ArrayBuffer(4) }))
    env.record = () => ({ stop })
    command({ type: 'open_recorder', cameraId: null, clipUrl: null })
    await settle()
    expect(events).toEqual([{ type: 'recorder_ready' }])
    command({ type: 'start_sentence' })
    command({ type: 'end_sentence' })
    await settle()
    expect(events.slice(1)).toEqual([{ type: 'recorded', mimeType: 'video/webm', data: expect.any(ArrayBuffer) }])
    expect(calls).toEqual([])
  })
  const recorder: MediaCommand = { type: 'open_recorder', cameraId: null, clipUrl: null }
  const file = { mimeType: 'video/webm', data: new ArrayBuffer(4) }
  it('watches the hands, so a thumb can answer, until it closes', async () => {
    command(recorder)
    await settle()
    expect(hands).not.toBeNull()
    command({ type: 'disconnect' })
    expect(hands).toBeNull()
  })
  it('stops by itself after 30 seconds and says that the sentence is over', async () => {
    const stop = vi.fn(async () => file)
    env.record = () => ({ stop })
    command(recorder)
    await settle()
    command({ type: 'start_sentence' })
    await vi.advanceTimersByTimeAsync(29_900)
    expect(stop).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(200)
    expect(types()).toEqual(['recorder_ready', 'signing_stopped', 'recorded'])
    command({ type: 'end_sentence' })
    await vi.advanceTimersByTimeAsync(60_000)
    expect(stop).toHaveBeenCalledTimes(1)
  })
  it('the 30 seconds start again with every sentence', async () => {
    const stop = vi.fn(async () => file)
    env.record = () => ({ stop })
    command(recorder)
    await settle()
    command({ type: 'start_sentence' })
    await vi.advanceTimersByTimeAsync(20_000)
    command({ type: 'end_sentence' })
    command({ type: 'start_sentence' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(stop).toHaveBeenCalledTimes(1)
  })
  it.each(['at the start', 'on the way', 'at the end'])('reports a recording that fails %s, once', async (when) => {
    env.record = (_stream, onProblem) => {
      if (when === 'at the start') throw new Error('no recorder')
      if (when === 'on the way') setTimeout(onProblem, 100)
      return { stop: async () => (when === 'at the end' ? Promise.reject(new Error('lost')) : file) }
    }
    command(recorder)
    await settle()
    command({ type: 'start_sentence' })
    await vi.advanceTimersByTimeAsync(200)
    command({ type: 'end_sentence' })
    await settle()
    expect(events.filter((e) => e.type === 'error')).toEqual([{ type: 'error', code: 'recording_failed', fatal: false }])
    expect(types()).not.toContain('recorded')
  })
  it('a recording that fails late does not take the next one with it', async () => {
    let lose: (e: Error) => void = () => undefined
    const files = [() => new Promise<typeof file>((_, reject) => (lose = reject)), async () => file]
    env.record = () => ({ stop: files.shift()! })
    command(recorder)
    await settle()
    command({ type: 'start_sentence' })
    command({ type: 'end_sentence' })
    command({ type: 'start_sentence' })
    lose(new Error('lost'))
    await settle()
    command({ type: 'end_sentence' })
    await settle()
    expect(types()).toEqual(['recorder_ready', 'error', 'recorded'])
  })
  it('a clip that cannot be swapped in is a problem, not silence', async () => {
    command({ ...recorder, clipUrl: 'signos-clip://a' })
    await settle()
    source.swap = async () => Promise.reject(new Error('gone'))
    command({ type: 'play_clip', clipUrl: 'signos-clip://b' })
    await settle()
    expect(events.at(-1)).toEqual({ type: 'error', code: 'clip_failed', fatal: true })
  })
})
