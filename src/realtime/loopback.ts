import type { MediaEnv } from './session'

/**
 * A stand-in for Sign-Speak, used only in mock builds (VITE_MOCK=1). It answers the call with a real second
 * WebRTC peer in the same page, so the call, the events and the avatar track are tested without any cost.
 * It does not read signing: the check script calls `mockSign("open notepad")` to say what was "signed".
 */
export function loopbackFetch(): MediaEnv['fetch'] {
  let pc: RTCPeerConnection | null = null
  let channel: RTCDataChannel | null = null
  let item = 0
  let stopped: () => void = () => undefined
  const send = (e: Record<string, unknown>) => channel?.readyState === 'open' && channel.send(JSON.stringify({ event_id: crypto.randomUUID(), client_event_id: null, ...e }))
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  const canvas = document.createElement('canvas')
  canvas.width = 480
  canvas.height = 360
  const ctx = canvas.getContext('2d')!
  let caption = ''
  const paint = () => {
    ctx.fillStyle = '#d7dde0'
    ctx.fillRect(0, 0, 480, 360)
    ctx.fillStyle = '#14181b'
    ctx.font = '24px Segoe UI'
    ctx.fillText('Mock avatar', 24, 48)
    ctx.fillText(caption, 24, 180, 430)
    ctx.fillRect(24 + ((performance.now() / 10) % 400), 300, 24, 24)
  }

  async function sentence(text: string): Promise<void> {
    const item_id = `item_${++item}`
    send({ type: 'sign_activity_detection.activity', state: 'signing' })
    const words = text.split(' ')
    for (let i = 1; i <= words.length; i++) {
      await wait(250)
      send({ type: 'slr.transcript.delta', item_id, text: words.slice(0, i).join(' ') })
    }
    await wait(200)
    // The app answers this with slr.stop. The final words wait for it, as they do in a real call.
    setTimeout(() => send({ type: 'sign_activity_detection.activity', state: 'idle' }))
    await new Promise<void>((r) => (stopped = r))
    await wait(600)
    send({ type: 'slr.transcript.done', item_id, model: 'mock', text, segments: [{ id: `seg_${item}`, start: 0, end: 1, text }], confidence: 0.6 })
  }
  Object.assign(window, { mockSign: sentence, mockEvent: send })

  async function onClient(e: { type: string; text?: string }): Promise<void> {
    if (e.type === 'slg.render') {
      caption = e.text ?? ''
      const item_id = `avatar_${++item}`
      await wait(400)
      send({ type: 'slg.render.started', item_id, text: caption })
      await wait(1500)
      send({ type: 'slg.render.done', item_id, status: 'completed' })
      caption = ''
    }
    if (e.type === 'slg.cancel') send({ type: 'slg.canceled' })
    if (e.type === 'slr.start') send({ type: 'slr.started' })
    if (e.type === 'slr.stop') {
      send({ type: 'slr.stopped' })
      stopped()
    }
  }

  return async (_url, init) => {
    const method = init?.method ?? 'GET'
    if (method === 'POST') {
      pc = new RTCPeerConnection()
      const peer = pc
      pc.ondatachannel = ({ channel: c }) => {
        channel = c
        c.onmessage = (m) => void onClient(JSON.parse(String(m.data)))
        const begin = async () => {
          send({ type: 'session.created', session: { id: 'call_mock' } })
          send({ type: 'session.waiting', queue_position: 1 })
          await wait(500)
          send({ type: 'session.admitted' })
        }
        if (c.readyState === 'open') void begin()
        else c.onopen = () => void begin()
      }
      await pc.setRemoteDescription({ type: 'offer', sdp: String(init?.body) })
      const kinds = pc.getTransceivers().map((t) => t.receiver.track.kind)
      if (kinds.join() !== 'audio,video') return Response.json({ error: { code: 'invalid_sdp' } }, { status: 400 })
      const track = canvas.captureStream(20).getVideoTracks()[0]!
      const video = pc.getTransceivers()[1]!
      video.direction = 'sendrecv'
      await video.sender.replaceTrack(track)
      setInterval(paint, 50)
      await pc.setLocalDescription(await pc.createAnswer())
      await new Promise<void>((r) => {
        if (peer.iceGatheringState === 'complete') r()
        peer.onicegatheringstatechange = () => peer.iceGatheringState === 'complete' && r()
      })
      return new Response(pc.localDescription!.sdp, { status: 201, headers: { location: '/v1/realtime/calls/call_mock' } })
    }
    if (method === 'PATCH' && pc) {
      let mid = '0'
      for (const line of String(init?.body).split('\r\n')) {
        if (line.startsWith('a=mid:')) mid = line.slice(6)
        if (line.startsWith('a=candidate')) await pc.addIceCandidate({ candidate: line.slice(2), sdpMid: mid })
      }
    }
    if (method === 'DELETE') pc?.close()
    return new Response(null, { status: 204 })
  }
}
