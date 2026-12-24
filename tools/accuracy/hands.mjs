/** Runs the app's hand tracker over the accuracy clips and keeps all 21 points of each hand, 20 times a second.
 * Run: SITE=<a checkout of site/ with node_modules> node tools/accuracy/hands.mjs */
import { createReadStream, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const site = process.env.SITE
const { chromium } = await import(pathToFileURL(join(site, 'node_modules/@playwright/test/index.mjs')).href)
const root = resolve(import.meta.dirname, '../..')
const OUT = join(root, 'out/acc/hands.json')
const kept = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}
const dirs = { '/lib/': join(site, 'node_modules/@mediapipe/tasks-vision'), '/hands/': join(root, 'src/renderer/public/hands'), '/clips/': join(root, 'out/acc/clips') }
const types = { mjs: 'text/javascript', js: 'text/javascript', wasm: 'application/wasm', mp4: 'video/mp4' }
const server = createServer((req, res) => {
  const [dir, base] = Object.entries(dirs).find(([d]) => req.url.startsWith(d)) ?? []
  if (!dir) return res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>')
  const file = join(base, req.url.slice(dir.length))
  const size = statSync(file).size
  const type = types[file.split('.').at(-1)] ?? 'application/octet-stream'
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '')
  const from = range ? Number(range[1]) : 0
  const to = range?.[2] ? Number(range[2]) : size - 1
  res.writeHead(range ? 206 : 200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': to - from + 1, ...(range && { 'content-range': `bytes ${from}-${to}/${size}` }) })
  createReadStream(file, { start: from, end: to }).pipe(res)
}).listen(0)
const url = `http://localhost:${server.address().port}`
const todo = readdirSync(dirs['/clips/']).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)).filter((id) => !kept[id])
const browser = await chromium.launch()
await Promise.all(Array.from({ length: 5 }, async () => {
  const page = await browser.newPage()
  await page.goto(url)
  await page.evaluate(async () => {
    const { HandLandmarker } = await import('/lib/vision_bundle.mjs')
    window.open_ = () => HandLandmarker.createFromOptions(
      { wasmLoaderPath: '/lib/wasm/vision_wasm_internal.js', wasmBinaryPath: '/lib/wasm/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetPath: '/hands/hand_landmarker.task', delegate: 'CPU' }, runningMode: 'VIDEO', numHands: 2 })
    window.tracker = await window.open_()
    window.at = 1
  })
  for (let id = todo.shift(); id; id = todo.shift()) {
    kept[id] = await page.evaluate(async (clip) => {
      const video = document.createElement('video')
      video.muted = true
      video.src = `/clips/${clip}.mp4`
      await new Promise((r) => (video.oncanplaythrough = r))
      const canvas = new OffscreenCanvas(640, 480)
      const g = canvas.getContext('2d')
      const s = Math.min(640 / video.videoWidth, 480 / video.videoHeight)
      const frames = []
      window.at += 5000
      for (let t = 0.001; t < video.duration; t += 0.05) {
        video.currentTime = t
        await new Promise((r) => (video.onseeked = r))
        g.fillStyle = '#fff'
        g.fillRect(0, 0, 640, 480)
        g.drawImage(video, (640 - video.videoWidth * s) / 2, (480 - video.videoHeight * s) / 2, video.videoWidth * s, video.videoHeight * s)
        window.at += 50
        frames.push(window.tracker.detectForVideo(canvas, window.at).landmarks.map((h) => h.map((p) => ({ x: +p.x.toFixed(4), y: +p.y.toFixed(4) }))))
      }
      return frames
    }, id)
  }
}))
await browser.close()
server.close()
writeFileSync(OUT, JSON.stringify(kept))
console.log(Object.keys(kept).length, 'clips tracked')
