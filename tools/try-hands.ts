/**
 * Plays the test clips through the hand tracker in the mock build. No paid call.
 * Also checks that ordinary signing is not taken for a held thumb.
 * Prints load time, frame rate, the longest freeze of the window, and the motion measure over time.
 * Run: npm run build:mock, then npx tsx tools/try-hands.ts clip-id [clip-id ...]
 */
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Point } from '../src/realtime/motion'
import { createHold, thumb } from '../src/realtime/thumb'
import { PORT, page, sleep } from './drive'

const server = createServer((_req, res) =>
  res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ok: true, clientSecret: 'x', expiresAt: 0, iceServers: [], maxSeconds: 600, sessionsLeftToday: 8 }))
).listen(8798, '127.0.0.1')
const electron = createRequire(import.meta.url)('electron') as unknown as string
const app = spawn(electron, [join('out-mock', 'main', 'index.js'), `--remote-debugging-port=${PORT}`], {
  env: { ...process.env, SIGNOS_PROFILE: mkdtempSync(join(tmpdir(), 'signos-hands-')) },
  stdio: 'ignore'
})
try {
  const overlay = await page('overlay.html')
  await overlay.run(`window.signos.setAccessCode('E2E-CODE-1')`)
  await overlay.run(`(() => {
    window.frames_ = []; window.freeze = 0; let last = performance.now()
    window.onHands((h) => window.frames_.push([Math.round(performance.now()), h.seen, Math.round(h.motion * 100) / 100, h.hands]))
    setInterval(() => { const n = performance.now(); window.freeze = Math.max(window.freeze, n - last); last = n }, 5)
    window.t0 = performance.now() })()`)
  // Loading: how long the window froze while the tracker started.
  await sleep(9000)
  console.log(`longest freeze while loading ${(await overlay.run<number>('window.freeze')).toFixed(0)} ms`)
  await overlay.run('window.t0 = performance.now()')
  for (const clip of process.argv.slice(2)) {
    await overlay.run(`window.frames_.length = 0; window.freeze = 0; window.signos.playSampleClip(${JSON.stringify(clip)})`)
    for (let i = 0; i < 200 && !(await overlay.run<number>('window.frames_.length')); i++) await sleep(100)
    await sleep(5500)
    const frames = await overlay.run<[number, number, number, Point[][]][]>('window.frames_')
    const span = (frames.at(-1)![0] - frames[0]![0]) / 1000
    console.log(clip, `first frame ${(frames[0]![0] - (await overlay.run<number>('window.t0'))).toFixed(0)} ms, ${(frames.length / span).toFixed(1)} fps, longest freeze ${(await overlay.run<number>('window.freeze')).toFixed(0)} ms`)
    console.log(frames.filter((_, i) => i % 4 === 0).map(([, seen, motion]) => `${seen}:${motion}`).join(' '))
    const hold = createHold()
    const holds = frames.map(([at, , , hands]) => hold(hands.map((h) => thumb(h.map((p) => ({ x: (p.x * 4) / 3, y: p.y })))).find(Boolean) ?? null, at))
    console.log(`longest thumb ${(Math.max(...holds.map((h) => h.progress)) * 1000).toFixed(0)} ms${holds.some((h) => h.done) ? '  WRONG ANSWER' : ''}`)
    await overlay.shot(`hands-${clip}`)
    await overlay.run(`window.t0 = performance.now()`)
  }
  console.log('page errors', overlay.errors)
} catch (e) {
  console.log('FAIL', e)
}
app.kill()
server.close()
process.exit(0)
