import { readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Runs the app's hand tracker over the synthetic clips once and saves the path of one fingertip for each.
 * The orange line on the page then follows the real movement without loading the tracker.
 * Needs `npm run media`, and `npm run dev` running.
 */
const media = resolve(import.meta.dirname, '../public/media')
const ids = readdirSync(media).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4))
const browser = await chromium.launch()
const context = await browser.newContext()

const track = async (id) => {
  const page = await context.newPage()
  await page.goto('http://localhost:5310/')
  const found = await page.evaluate(async (clip) => {
    const { HandLandmarker } = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')
    const wasm = '/node_modules/@mediapipe/tasks-vision/wasm'
    const tracker = await HandLandmarker.createFromOptions(
      { wasmLoaderPath: `${wasm}/vision_wasm_internal.js`, wasmBinaryPath: `${wasm}/vision_wasm_internal.wasm` },
      { baseOptions: { modelAssetPath: '/hands/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 }
    )
    const video = document.createElement('video')
    video.muted = true
    video.src = `/media/${clip}.mp4`
    await new Promise((r) => (video.oncanplaythrough = r))
    const trace = []
    let last = null
    for (let i = 0; i / 20 < video.duration; i++) {
      video.currentTime = i / 20 + 0.001
      await new Promise((r) => (video.onseeked = r))
      const tips = tracker.detectForVideo(video, (i + 1) * 50).landmarks.map((h) => h[8])
      // Follow the same hand while it is there. Start with the one that is raised higher.
      const tip = tips.sort((a, b) => (last ? Math.hypot(a.x - last.x, a.y - last.y) - Math.hypot(b.x - last.x, b.y - last.y) : a.y - b.y))[0]
      if (tip) last = tip
      if (last) trace.push([Math.round(last.x * 1000) / 1000, Math.round(last.y * 1000) / 1000])
    }
    return { length: video.duration, trace }
  }, id)
  await page.close()
  return [id, found]
}
const out = {}
for (let i = 0; i < ids.length; i += 3) for (const [id, found] of await Promise.all(ids.slice(i, i + 3).map(track))) out[id] = found
await browser.close()
writeFileSync(resolve(import.meta.dirname, '../src/data/traces.json'), JSON.stringify(out) + '\n')
for (const [id, t] of Object.entries(out)) console.log(id, t.length, t.trace.length)
