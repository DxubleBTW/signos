import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Runs the hand tracker over the synthetic clip once and saves the points, so the story can show real tracked hands
 * without loading the tracker. Needs `npm run dev` running and the clip in public/media.
 */
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto('http://localhost:5310/')
const frames = await page.evaluate(async () => {
  const { HandLandmarker } = await import('/node_modules/@mediapipe/tasks-vision/vision_bundle.mjs')
  const tracker = await HandLandmarker.createFromOptions(
    { wasmLoaderPath: '/hands/vision_wasm_module_internal.js', wasmBinaryPath: '/hands/vision_wasm_module_internal.wasm' },
    { baseOptions: { modelAssetPath: '/hands/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 }
  )
  const video = document.createElement('video')
  video.muted = true
  video.src = '/media/open-notepad.mp4'
  await new Promise((r) => (video.oncanplaythrough = r))
  const out = []
  for (let i = 0; i / 20 < video.duration; i++) {
    video.currentTime = i / 20 + 0.001
    await new Promise((r) => (video.onseeked = r))
    // The clip is slowed down for the tracker, which expects time to move on.
    out.push(tracker.detectForVideo(video, (i + 1) * 50).landmarks.map((h) => h.flatMap((p) => [Math.round(p.x * 1000), Math.round(p.y * 1000)])))
  }
  return out
})
await browser.close()
writeFileSync(resolve(import.meta.dirname, '../src/data/open-notepad.hands.json'), JSON.stringify({ fps: 20, wide: 1.25, frames }))
console.log(`${frames.length} pictures, ${frames.filter((f) => f.length).length} with hands`)
