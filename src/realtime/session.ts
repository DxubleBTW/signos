import type { HandFrame } from './hands'
import { createTurns } from './turns'
import type { HandPoints, MediaBridge, MediaCommand, MediaEvent, Segment } from '@shared/media'

/**
 * The real-time call with Sign-Speak. Runs in the overlay window, which owns the camera.
 * Contract: https://docs.sign-speak.com/guides/realtime.md
 */

const CALLS = 'https://api.sign-speak.com/v1/realtime/calls'
const ANSWER_TIMEOUT_MS = 20_000
const DROP_TIMEOUT_MS = 6_000
/** Sign-Speak refuses a request with more than 64. A PC with several network adapters finds more than that. */
const MAX_CANDIDATES = 50
const START_KBPS = 1500
/** Enough to read hands at 640 by 480. A still picture sends almost nothing, and then Chromium guesses far too low when signing starts. */
const LEAST_KBPS = 600
const MAX_BITRATE = 2_500_000
/** Signing is noticed after it starts, so earlier frames are read too. Used when the hands did not show how many. */
const USUAL_MISSED_MS = 1200
const LEAD_IN_MS = 300
const MOST_MISSED_MS = 5000
/** Video takes longer to arrive than events. Without this wait the last sign of a clip would be cut off. */
const VIDEO_LAG_MS = 300
const BY_HAND_LIMIT_MS = 60_000
const RECORDING_LIMIT_MS = 30_000
const TICK_MS = 100

export interface VideoSource {
  stream: MediaStream
  /** Plays a clip from the start. Does nothing for a camera. */
  play(on: { onStart(): void; onEnd(): void }): void
  /** Changes the clip. The stream stays the same. */
  swap(clipUrl: string): Promise<void>
  stop(): void
}
export interface Recording {
  stop(): Promise<{ mimeType: string; data: ArrayBuffer }>
}
export interface MediaEnv {
  Peer: typeof RTCPeerConnection
  fetch: typeof fetch
  openCamera(cameraId: string | null): Promise<VideoSource>
  openClip(clipUrl: string): Promise<VideoSource>
  /** `onProblem` is called when it breaks on the way. */
  record(stream: MediaStream, onProblem: () => void): Recording
  show(name: 'camera' | 'avatar', stream: MediaStream | null): void
  /** Follows the hands on this PC. Returns a function that stops it. */
  watchHands(stream: MediaStream, cb: (frame: HandFrame) => void): () => void
  now(): number
}

interface Active {
  startSentence(): void
  endSentence(): void
  playClip(url: string): void
  sign(text: string): void
  stopSigning(): void
  close(): void
}

type ServerEvent = Record<string, unknown> & { type: string }
type Connect = Extract<MediaCommand, { type: 'connect' }>

function cameraProblem(e: unknown): string {
  const name = e instanceof DOMException ? e.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'camera_denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'camera_missing'
  return 'camera_busy'
}

function parse(data: unknown): ServerEvent | null {
  try {
    const e: unknown = JSON.parse(String(data))
    return typeof e === 'object' && e !== null && typeof (e as ServerEvent).type === 'string' ? (e as ServerEvent) : null
  } catch {
    return null
  }
}

function readSegments(raw: unknown): Segment[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((s: Partial<Segment> | null) =>
    typeof s?.id === 'string' && typeof s.text === 'string' ? [{ id: s.id, text: s.text, start: Number(s.start) || 0, end: Number(s.end) || 0 }] : []
  )
}

/**
 * Chromium starts video at 300 kbps and works up from there, so the first signs of a call would be blurry.
 * This asks it to start higher and not to go below what hands need.
 */
export function sharpFromTheStart(answer: string): string {
  const [head, ...sections] = answer.split(/(?=^m=)/m)
  const start = `x-google-start-bitrate=${START_KBPS};x-google-min-bitrate=${LEAST_KBPS}`
  return [
    head,
    ...sections.map((section) => {
      if (!section.startsWith('m=video')) return section
      for (const [line, type] of [...section.matchAll(/^a=rtpmap:(\d+) (?:VP8|VP9|H264|AV1)\/90000\r\n/gm)]) {
        const fmtp = new RegExp(`^(a=fmtp:${type} [^\\r\\n]*)`, 'm')
        section = fmtp.test(section) ? section.replace(fmtp, `$1;${start}`) : section.replace(line, `${line}a=fmtp:${type} ${start}\r\n`)
      }
      return section
    })
  ].join('')
}

const MOST_KEPT_MS = 30_000

/** Keeps how the hands moved in the last seconds, so a sentence can be compared with ones the user taught. */
function createKeeper(now: () => number) {
  let kept: { at: number; hands: HandPoints }[] = []
  let from = 0
  const short = (n: number) => Math.round(n * 1000) / 1000
  return {
    see(hands: HandPoints): void {
      const first = kept.findIndex((f) => now() - f.at <= MOST_KEPT_MS)
      if (first > 0) kept = kept.slice(first)
      kept.push({ at: now(), hands })
    },
    begin(missedMs: number): void {
      from = now() - missedMs
    },
    take: (): HandPoints[] => kept.filter((f) => f.at >= from).map((f) => f.hands.map((h) => h.map((p) => ({ x: short(p.x), y: short(p.y) }))))
  }
}

/** Sentences marked by hand, or by the clip itself, share this with the recorder. */
function clipPlayer(source: VideoSource, isClip: boolean, active: () => boolean, emit: (e: MediaEvent) => void, marks: { start(): void; end(): void }) {
  return () => {
    if (!isClip) return
    source.play({
      onStart: () => active() && marks.start(),
      onEnd: () => {
        if (!active()) return
        marks.end()
        emit({ type: 'source', source: 'clip', ended: true })
      }
    })
  }
}

function openCall(c: Connect, env: MediaEnv, emit: (e: MediaEvent) => void): Active {
  let open = true
  let source: VideoSource | null = null
  let pc: RTCPeerConnection | null = null
  let channel: RTCDataChannel | null = null
  let callUrl: string | null = null
  let play = (): void => undefined
  let live = false
  let signing = false
  /** The event that started the sentence, because a refusal names it. */
  let startId: string | null = null
  /** From the user's Start to the End, or until Sign-Speak refuses. */
  let started = false
  let stoppedAt: number | null = null
  let avatarBusy = false
  let dropped: ReturnType<typeof setTimeout> | undefined
  let byHandLimit: ReturnType<typeof setTimeout> | undefined
  let unwatch = (): void => undefined
  const found: (RTCIceCandidate | null)[] = []
  let trickling = false
  const moves = createKeeper(env.now)
  const auth = { authorization: `Bearer ${c.clientSecret}` }

  /** False if it could not be sent. */
  function startSentence(missedMs = 0): boolean {
    // A second press on Start is not a new sentence.
    if (started) return false
    startId = send('slr.start', { preroll_frames: Math.round((missedMs / 1000) * c.fps) })
    started = startId !== null
    if (started) moves.begin(missedMs)
    clearTimeout(byHandLimit)
    if (started && !c.handsFree) byHandLimit = setTimeout(endSentence, BY_HAND_LIMIT_MS)
    return started
  }
  function endSentence(): void {
    clearTimeout(byHandLimit)
    started = false
    send('slr.stop')
    setSigning(false)
  }
  const turns = createTurns({
    start(missed) {
      if (startSentence(Math.min((missed ?? USUAL_MISSED_MS) + LEAD_IN_MS, MOST_MISSED_MS))) setSigning(true)
    },
    stop: endSentence
  })
  const ticker = setInterval(() => turns.tick(env.now()), TICK_MS)
  const answerTimer = setTimeout(() => fail('connect_failed'), ANSWER_TIMEOUT_MS)

  function release(): void {
    open = false
    clearTimeout(answerTimer)
    clearTimeout(dropped)
    clearTimeout(byHandLimit)
    clearInterval(ticker)
    unwatch()
    source?.stop()
    env.show('camera', null)
    env.show('avatar', null)
    channel?.close()
    pc?.close()
  }
  function hangUp(): void {
    if (callUrl) void env.fetch(callUrl, { method: 'DELETE', headers: auth, keepalive: true }).catch(() => undefined)
  }
  function fail(code: string): void {
    if (!open) return
    hangUp()
    release()
    emit({ type: 'error', code, fatal: true })
  }
  /** Returns the id of the event, or null if it could not be sent. */
  function send(type: string, more: Record<string, unknown> = {}): string | null {
    if (channel?.readyState !== 'open') return null
    const event_id = crypto.randomUUID()
    channel.send(JSON.stringify({ type, event_id, ...more }))
    return event_id
  }
  function setSigning(now: boolean): void {
    if (now === signing) return
    signing = now
    if (!now) stoppedAt = env.now()
    if (now) return emit({ type: 'signing_started' })
    const hands = moves.take()
    emit({ type: 'signing_stopped', ...(hands.length > 0 && { hands }) })
  }

  /** Sends the candidates found so far as SDP fragments (RFC 8840), one request after the other. */
  function trickle(): void {
    if (trickling || !callUrl || !pc || !found.length || !open) return
    const batch = found.splice(0, MAX_CANDIDATES)
    const byMid = new Map<string, string[]>()
    let done = false
    for (const candidate of batch) {
      if (!candidate?.candidate) done = true
      else {
        const mid = candidate.sdpMid ?? '0'
        byMid.set(mid, [...(byMid.get(mid) ?? []), `a=${candidate.candidate}`])
      }
    }
    const lines: string[] = []
    for (const [mid, candidates] of byMid) {
      const kind = pc.getTransceivers().find((t) => t.mid === mid)?.receiver.track.kind ?? 'audio'
      lines.push(`m=${kind} 9 UDP/TLS/RTP/SAVPF 0`, `a=mid:${mid}`, ...candidates)
    }
    if (done) lines.push('a=end-of-candidates')
    trickling = true
    void env
      .fetch(callUrl, { method: 'PATCH', headers: { ...auth, 'content-type': 'application/trickle-ice-sdpfrag' }, body: `${lines.join('\r\n')}\r\n` })
      .catch(() => undefined)
      .then(() => {
        trickling = false
        trickle()
      })
  }

  function onServer(e: ServerEvent): void {
    switch (e.type) {
      case 'session.waiting':
        return emit({ type: 'waiting', position: typeof e.queue_position === 'number' ? e.queue_position : null })
      case 'session.admitted':
        if (live) return
        live = true
        emit({ type: 'admitted' })
        return play()
      case 'sign_activity_detection.activity':
        if (c.handsFree) turns.activity(e.state === 'signing', env.now())
        return
      case 'slr.started':
        if (!c.handsFree) setSigning(true)
        return
      case 'slr.stopped':
        if (!c.handsFree) setSigning(false)
        return
      case 'slr.transcript.delta':
        if (typeof e.text === 'string') emit({ type: 'partial', itemId: String(e.item_id), text: e.text })
        return
      case 'slr.transcript.done':
        if (typeof e.text !== 'string') return
        emit({
          type: 'final',
          itemId: String(e.item_id),
          text: e.text,
          segments: readSegments(e.segments),
          confidence: typeof e.confidence === 'number' ? e.confidence : null,
          delayMs: stoppedAt === null ? null : env.now() - stoppedAt
        })
        return
      case 'slg.render.started':
        avatarBusy = true
        return emit({ type: 'avatar', signing: true })
      case 'slg.render.done':
      case 'slg.canceled':
        if (avatarBusy) emit({ type: 'avatar', signing: false })
        avatarBusy = false
        return
      case 'usage.update': {
        const seconds = (e.usage as { input_seconds?: unknown } | undefined)?.input_seconds
        if (typeof seconds === 'number') emit({ type: 'usage', inputSeconds: seconds })
        return
      }
      case 'error': {
        const code = String((e.error as { code?: unknown } | undefined)?.code ?? 'internal_error')
        if (e.fatal === true) return fail(code)
        emit({ type: 'error', code, fatal: false })
        if (startId === null || e.client_event_id !== startId) return
        started = false
        clearTimeout(byHandLimit)
        if (signing) {
          signing = false
          emit({ type: 'signing_refused' })
        }
        return
      }
      case 'session.ended':
        release()
        return emit({ type: 'ended', reason: String(e.reason) })
    }
  }

  async function start(): Promise<void> {
    try {
      const opened = await (c.clipUrl ? env.openClip(c.clipUrl) : env.openCamera(c.cameraId))
      if (!open) return opened.stop()
      source = opened
    } catch (e) {
      return fail(c.clipUrl ? 'clip_failed' : cameraProblem(e))
    }
    env.show('camera', source.stream)
    unwatch = env.watchHands(source.stream, (hands) => {
      moves.see(hands.hands)
      if (c.handsFree && live) turns.hands(hands, env.now())
    })
    const marks = c.handsFree ? { start: () => turns.begin(env.now()), end: () => void setTimeout(() => open && turns.end(env.now()), VIDEO_LAG_MS) } : { start: () => void startSentence(), end: endSentence }
    play = clipPlayer(source, c.clipUrl !== null, () => open, emit, marks)

    try {
      pc = new env.Peer({ iceServers: c.iceServers })
      channel = pc.createDataChannel('sign-speak-events')
      channel.onmessage = ({ data }: MessageEvent) => {
        const e = open ? parse(data) : null
        if (e) onServer(e)
      }
      channel.onclose = () => fail('connection_lost')
      pc.ontrack = ({ track, streams }) => {
        if (open && track.kind === 'video') env.show('avatar', streams[0] ?? new MediaStream([track]))
      }
      pc.onicecandidate = ({ candidate }) => {
        found.push(candidate)
        trickle()
      }
      pc.onconnectionstatechange = () => {
        clearTimeout(dropped)
        if (pc?.connectionState === 'failed') fail('connection_lost')
        else if (pc?.connectionState === 'disconnected') dropped = setTimeout(() => fail('connection_lost'), DROP_TIMEOUT_MS)
      }
      // Sign-Speak reads audio from the first section and video from the second. No sound is sent.
      pc.addTransceiver('audio')
      const { sender } = pc.addTransceiver(source.stream.getVideoTracks()[0]!, { streams: [source.stream] })
      await pc.setLocalDescription(await pc.createOffer())
      if (!open) return

      const res = await env.fetch(CALLS, { method: 'POST', headers: { ...auth, 'content-type': 'application/sdp' }, body: pc.localDescription!.sdp })
      const location = res.headers.get('location')
      if (res.status !== 201 || !location) {
        const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null
        return fail(body?.error?.code ?? 'connect_failed')
      }
      const callId = location.split('/').at(-1)!
      callUrl = `${CALLS}/${encodeURIComponent(callId)}`
      if (!open) return hangUp()
      clearTimeout(answerTimer)
      emit({ type: 'call_opened', callId })
      await pc.setRemoteDescription({ type: 'answer', sdp: sharpFromTheStart(await res.text()) })
      const quality = sender.getParameters()
      for (const encoding of quality.encodings) encoding.maxBitrate = MAX_BITRATE
      await sender.setParameters(quality).catch(() => undefined)
      trickle()
    } catch {
      fail('connect_failed')
    }
  }
  void start()

  return {
    startSentence: () => void startSentence(),
    endSentence,
    playClip(url) {
      void source?.swap(url).then(
        () => open && live && play(),
        () => fail('clip_failed')
      )
    },
    sign(text) {
      if (avatarBusy) send('slg.cancel')
      send('slg.render', { text })
    },
    stopSigning: () => void send('slg.cancel'),
    close() {
      if (!open) return
      hangUp()
      release()
    }
  }
}

function openRecorder(c: Extract<MediaCommand, { type: 'open_recorder' }>, env: MediaEnv, emit: (e: MediaEvent) => void): Active {
  let open = true
  let source: VideoSource | null = null
  let recording: Recording | null = null
  let play = (): void => undefined
  let limit: ReturnType<typeof setTimeout> | undefined
  let unwatch = (): void => undefined

  /** Another sentence can still be recorded after this. */
  const broke = (): void => {
    if (open) emit({ type: 'error', code: 'recording_failed', fatal: false })
  }
  const start = (): void => {
    if (!source || recording) return
    try {
      const mine: Recording = env.record(source.stream, () => {
        if (recording !== mine) return
        clearTimeout(limit)
        recording = null
        broke()
      })
      recording = mine
    } catch {
      return broke()
    }
    // Someone who forgets to press End would wait for words that never come.
    limit = setTimeout(() => {
      emit({ type: 'signing_stopped' })
      end()
    }, RECORDING_LIMIT_MS)
  }
  const end = (): void => {
    const r = recording
    if (!r) return
    recording = null
    clearTimeout(limit)
    r.stop().then(({ mimeType, data }) => open && emit({ type: 'recorded', mimeType, data }), broke)
  }
  ;(c.clipUrl ? env.openClip(c.clipUrl) : env.openCamera(c.cameraId)).then(
    (opened) => {
      if (!open) return opened.stop()
      source = opened
      env.show('camera', opened.stream)
      // Nothing here needs the hands, but the thumb that answers Yes or No does.
      unwatch = env.watchHands(opened.stream, () => undefined)
      emit({ type: 'recorder_ready' })
      // The main process has to know when a clip's sentence starts and stops.
      const marks = {
        start() {
          // A clip that is swapped in the middle of a sentence goes on in the same recording.
          if (recording) return
          emit({ type: 'signing_started' })
          start()
        },
        end() {
          if (recording) emit({ type: 'signing_stopped' })
          end()
        }
      }
      play = clipPlayer(opened, c.clipUrl !== null, () => open, emit, marks)
      play()
    },
    (e: unknown) => {
      open = false
      emit({ type: 'error', code: c.clipUrl ? 'clip_failed' : cameraProblem(e), fatal: true })
    }
  )
  return {
    startSentence: start,
    endSentence: end,
    playClip: (url) =>
      void source?.swap(url).then(
        () => open && play(),
        () => open && emit({ type: 'error', code: 'clip_failed', fatal: true })
      ),
    sign: () => undefined,
    stopSigning: () => undefined,
    close() {
      open = false
      clearTimeout(limit)
      unwatch()
      source?.stop()
      env.show('camera', null)
    }
  }
}

/** Listens to the main process and runs at most one call or recorder at a time. */
export function startMedia(bridge: MediaBridge, env: MediaEnv): () => void {
  let active: Active | null = null
  const replace = (next: Active | null): void => {
    active?.close()
    active = next
  }
  const off = bridge.onCommand((c) => {
    switch (c.type) {
      case 'connect':
        replace(null)
        return replace(openCall(c, env, bridge.emit))
      case 'open_recorder':
        replace(null)
        return replace(openRecorder(c, env, bridge.emit))
      case 'disconnect':
        return replace(null)
      case 'start_sentence':
        return active?.startSentence()
      case 'end_sentence':
        return active?.endSentence()
      case 'play_clip':
        return active?.playClip(c.clipUrl)
      case 'sign':
        return active?.sign(c.text)
      case 'stop_signing':
        return active?.stopSigning()
    }
  })
  return () => {
    off()
    replace(null)
  }
}
