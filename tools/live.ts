/**
 * Plays the synthetic clips through the real app and the real Sign-Speak service, and prints words and delays.
 * Costs credits: about $0.05 a clip. Needs `npm run build` and the server on port 8787.
 * Nothing it recognizes is run: every action is answered with No.
 * Run: npx tsx tools/live.ts CODE clip-id [clip-id ...]
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PORT, page, sleep } from './drive'

const [code, ...clips] = process.argv.slice(2)
const profile = mkdtempSync(join(tmpdir(), 'signos-live-'))
// Without this the first-start window opens.
writeFileSync(join(profile, 'settings.json'), JSON.stringify({ onboardingDone: true }))
const delays = join('e2e-shots', 'live-delays.jsonl')
const electron = createRequire(import.meta.url)('electron') as unknown as string
const app = spawn(electron, ['.', `--remote-debugging-port=${PORT}`], { env: { ...process.env, SIGNOS_PROFILE: profile, SIGNOS_LOG_DELAYS: delays }, stdio: 'ignore' })

try {
  const overlay = await page('overlay.html')
  // With --trace, prints each request to Sign-Speak. Addresses are masked.
  if (process.env.TRACE)
    await overlay.run(`(() => { const real = window.fetch; window.trace = []; window.fetch = async (u, i) => { const r = await real(u, i); if (String(u).includes('realtime')) { const e = { at: Math.round(performance.now()), method: i?.method, status: r.status, body: i?.method === 'PATCH' ? i.body : undefined, answer: r.status >= 400 ? await r.clone().text() : undefined }; window.trace.push(e) } return r } })()`)
  // With STATS=1, prints what was sent and what came back, because a bad picture or a slow line reads badly.
  if (process.env.STATS)
    await overlay.run(`(() => {
      window.sent = []
      const note = (e) => window.sent.push({ t: Math.round(performance.now() - window.t0), ...e })
      const make = RTCPeerConnection.prototype.createDataChannel
      RTCPeerConnection.prototype.createDataChannel = function (...a) {
        window.pc = this
        const c = make.apply(this, a)
        c.addEventListener('message', (m) => {
          const e = JSON.parse(m.data)
          if (e.type === 'session.created') note({ got: 'session', fps: e.session?.config?.slr?.fps })
          else if (/activity|slr.st|done|admitted|error/.test(e.type)) note({ got: e.type, state: e.state, text: e.text, code: e.error?.code })
        })
        return c
      }
      const send = RTCDataChannel.prototype.send
      RTCDataChannel.prototype.send = function (d) { const e = JSON.parse(d); note({ sent: e.type, preroll: e.preroll_frames }); return send.call(this, d) }
      let was
      setInterval(async () => {
        if (window.pc?.connectionState !== 'connected') return
        const all = [...(await window.pc.getStats()).values()]
        const v = all.find((r) => r.type === 'outbound-rtp' && r.kind === 'video'), far = all.find((r) => r.type === 'remote-inbound-rtp' && r.kind === 'video')
        const pair = all.filter((r) => r.type === 'candidate-pair' && r.bytesSent).sort((a, b) => b.lastPacketSentTimestamp - a.lastPacketSentTimestamp)[0], mine = all.find((r) => r.id === pair?.localCandidateId)
        if (was) note({ fps: v.framesSent - was.framesSent, kbps: Math.round((v.bytesSent - was.bytesSent) * 8 / (v.timestamp - was.timestamp)), aim: Math.round((v.targetBitrate ?? 0) / 1000), qp: Math.round((v.qpSum - was.qpSum) / Math.max(1, v.framesEncoded - was.framesEncoded)), room: Math.round((pair?.availableOutgoingBitrate ?? 0) / 1000), rtt: Math.round((pair?.currentRoundTripTime ?? 0) * 1000), far: Math.round((far?.roundTripTime ?? 0) * 1000), waits: Math.round((v.totalPacketSendDelay - was.totalPacketSendDelay) * 1000 / Math.max(1, v.packetsSent - was.packetsSent)), lost: far?.packetsLost, way: mine?.candidateType, codec: all.find((r) => r.id === v.codecId)?.mimeType, hidden: document.hidden })
        was = v
      }, 1000)
    })()`)
  await overlay.run(`
    window.log = []; window.t0 = performance.now()
    window.signosMediaLog = []
    window.signos.onState((s) => window.log.push({ t: Math.round(performance.now() - window.t0), phase: s.phase, words: s.transcript?.text ?? null, final: s.transcript?.final, title: s.action?.title ?? null, avatar: s.avatarSigning, message: s.message, mode: s.mode }))
    window.signos.updateSettings({ autoRunSeconds: 0, onboardingDone: true })`)
  const ok = await overlay.run<{ ok: boolean; message: string }>(`window.signos.setAccessCode(${JSON.stringify(code)})`)
  if (!ok.ok) throw new Error(ok.message)
  for (const clip of clips) {
    await overlay.run(`window.log.length = 0; window.t0 = performance.now(); window.signos.playSampleClip(${JSON.stringify(clip)})`)
    let last = 0
    for (let i = 0; i < 450; i++) {
      await sleep(100)
      const log = await overlay.run<any[]>('window.log')
      for (const e of log.slice(last)) console.log(clip.padEnd(15), JSON.stringify(e))
      last = log.length
      const started = log.findIndex((e) => e.phase === 'signing')
      const after = started < 0 ? [] : log.slice(started)
      const end = after.at(-1)
      if (log.at(-1)?.phase === 'failed') break
      if (end && ['ready', 'unclear'].includes(end.phase)) break
      if (end && ['review', 'confirm'].includes(end.phase) && after.some((e) => e.avatar)) break
    }
    await sleep(2500)
    await overlay.shot(`live-${clip}`)
    await overlay.run('window.signos.cancel()')
    await sleep(300)
  }
  if (process.env.STATS) for (const e of await overlay.run<any[]>('window.sent')) console.log('sent', JSON.stringify(e))
  if (process.env.TRACE) for (const e of await overlay.run<any[]>('window.trace')) console.log(e.at, e.method, e.status, e.answer ?? '', String(e.body ?? '').replace(/\d+\.\d+\.\d+\.\d+|[0-9a-f]+:[0-9a-f:]{6,}|[0-9a-f-]{36}/gi, 'ADDR'))
  console.log('page errors', overlay.errors)
  await overlay.run('window.signos.stopListening()')
  await sleep(1500)
} catch (e) {
  console.log('FAIL', e)
}
app.kill()
process.exit(0)
