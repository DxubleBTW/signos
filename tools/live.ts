/**
 * Plays the synthetic clips through the real app and the real Sign-Speak service, and prints words and delays.
 * Costs credits: about $0.05 a clip. Needs `npm run build` and the server on port 8787.
 * Nothing it recognizes is run: every action is answered with No.
 * Run: npx tsx tools/live.ts CODE clip-id [clip-id ...]
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PORT, page, sleep } from './drive'

const [code, ...clips] = process.argv.slice(2)
const profile = mkdtempSync(join(tmpdir(), 'signos-live-'))
const delays = join('e2e-shots', 'live-delays.jsonl')
const electron = createRequire(import.meta.url)('electron') as unknown as string
const app = spawn(electron, ['.', `--remote-debugging-port=${PORT}`], { env: { ...process.env, SIGNOS_PROFILE: profile, SIGNOS_LOG_DELAYS: delays }, stdio: 'ignore' })

try {
  const overlay = await page('overlay.html')
  // With --trace, prints each request to Sign-Speak. Addresses are masked.
  if (process.env.TRACE)
    await overlay.run(`(() => { const real = window.fetch; window.trace = []; window.fetch = async (u, i) => { const r = await real(u, i); if (String(u).includes('realtime')) { const e = { at: Math.round(performance.now()), method: i?.method, status: r.status, body: i?.method === 'PATCH' ? i.body : undefined, answer: r.status >= 400 ? await r.clone().text() : undefined }; window.trace.push(e) } return r } })()`)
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
  if (process.env.TRACE) for (const e of await overlay.run<any[]>('window.trace')) console.log(e.at, e.method, e.status, e.answer ?? '', String(e.body ?? '').replace(/\d+\.\d+\.\d+\.\d+|[0-9a-f]+:[0-9a-f:]{6,}|[0-9a-f-]{36}/gi, 'ADDR'))
  console.log('page errors', overlay.errors)
  await overlay.run('window.signos.stopListening()')
  await sleep(1500)
} catch (e) {
  console.log('FAIL', e)
}
app.kill()
process.exit(0)
