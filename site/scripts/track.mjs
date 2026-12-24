import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Runs the app's hand tracker over the synthetic clips once and saves the path of one fingertip for each,
 * and all 21 points of both hands for the clip that visitors drag through.
 * The page then shows the real movement without loading the tracker.
 * Usage: npm run track -- [clip names]. Without names it does all of them.
 * Needs `npm run media`, and `npm run dev` running.
 */
const media = resolve(import.meta.dirname, '../public/media')
const named = process.argv.slice(2)
const ids = readdirSync(media).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)).filter((id) => !named.length || named.includes(id))
const FULL = 'close-notepad'
const PORT = process.env.PORT ?? 5312
const browser = await chromium.launch()
const context = await browser.newContext()

const track = async (id) => {
  const page = await context.newPage()
  await page.goto(`http://localhost:${PORT}/`)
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
    const points = []
    let last = null
    for (let i = 0; i / 20 < video.duration; i++) {
      video.currentTime = i / 20 + 0.001
      await new Promise((r) => (video.onseeked = r))
      const seen = tracker.detectForVideo(video, (i + 1) * 50)
      points.push(seen.landmarks.map((h, n) => ({ side: seen.handedness[n][0].categoryName, at: h.flatMap((p) => [Math.round(p.x * 1000), Math.round(p.y * 1000)]) })))
      const tips = seen.landmarks.map((h) => h[8])
      // Follow the same hand while it is there. Start with the one that is raised higher.
      const tip = tips.sort((a, b) => (last ? Math.hypot(a.x - last.x, a.y - last.y) - Math.hypot(b.x - last.x, b.y - last.y) : a.y - b.y))[0]
      if (tip) last = tip
      if (last) trace.push([Math.round(last.x * 1000) / 1000, Math.round(last.y * 1000) / 1000])
    }
    return { length: video.duration, trace, points }
  }, id)
  await page.close()
  return [id, found]
}
const out = {}
for (let i = 0; i < ids.length; i += 3) for (const [id, found] of await Promise.all(ids.slice(i, i + 3).map(track))) out[id] = found
await browser.close()

/** One list per hand, one entry per frame: x and y of 21 points, in thousandths of the picture. A frame without the hand takes the nearest one that has it, or null when it is gone for long. */
const byHand = (frames, side) => {
  const own = frames.map((hands) => hands.find((h) => h.side === side)?.at ?? null)
  return own.map((at, i) => {
    if (at) return at
    for (let far = 1; far <= 3; far++) if (own[i - far] ?? own[i + far]) return own[i - far] ?? own[i + far]
    return null
  })
}
if (out[FULL]) {
  const { length, points } = out[FULL]
  writeFileSync(resolve(import.meta.dirname, '../src/data/hands.json'), JSON.stringify({ length, hands: ['Left', 'Right'].map((side) => byHand(points, side)) }) + '\n')
}
for (const t of Object.values(out)) delete t.points
const file = resolve(import.meta.dirname, '../src/data/traces.json')
writeFileSync(file, JSON.stringify({ ...(named.length && JSON.parse(readFileSync(file, 'utf8'))), ...out }) + '\n')
for (const [id, t] of Object.entries(out)) console.log(id, t.length, t.trace.length)
