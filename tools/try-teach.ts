/** Teaches the real app one command with a video in place of the webcam, and lets it check itself. Free: nothing is sent.
 * Run after `npm run build:mock`: npx tsx tools/try-teach.ts <clip.mp4> "Open Google." */
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { page, PORT, sleep } from './drive'

const [clip, sentence] = process.argv.slice(2) as [string, string]
const dir = mkdtempSync(join(tmpdir(), 'signos-teach-'))
const camera = join(dir, 'camera.mjpeg')
// Chromium plays this file again and again. The still end is the rest between two sentences.
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', clip, '-an', '-vf', 'scale=640:480:force_original_aspect_ratio=increase,crop=640:480,tpad=stop_mode=add:color=white:stop_duration=2.5', '-r', '30', '-c:v', 'mjpeg', '-q:v', '3', '-pix_fmt', 'yuvj420p', camera])
const app = spawn(createRequire(import.meta.url)('electron') as unknown as string, [join('out-mock', 'main', 'index.js'), '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${camera}`, `--remote-debugging-port=${PORT}`], { env: { ...process.env, SIGNOS_PROFILE: dir, SIGNOS_HIDDEN: '1' }, stdio: 'ignore' })
try {
  const panel = await page('panel.html')
  await panel.run(`location.hash = '#/signs'`)
  await sleep(800)
  await panel.run(`(() => { const s = document.querySelector('select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(s, ${JSON.stringify(sentence)}); s.dispatchEvent(new Event('change', { bubbles: true })) })()`)
  await sleep(300)
  await panel.run(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes('Turn on my camera')).click()`)
  let last = ''
  let checks = 0
  for (const end = Date.now() + 40_000; Date.now() < end && checks < 3; await sleep(100)) {
    const now = await panel.run<string>(`document.querySelector('.teach-status').innerText`)
    if (now === last) continue
    console.log(now)
    last = now
    if (/knew it|not sure|took that/.test(now)) {
      checks++
      if (checks === 1) await panel.shot('teach')
      await sleep(1000)
    }
  }
  console.log(JSON.stringify((await panel.run<{ taught: unknown }>(`window.signos.listSigns()`)).taught), 'errors:', panel.errors)
} finally {
  app.kill()
}
