import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/**
 * Measures how smoothly the first page scrolls, with the processor slowed down 4 times: `node scripts/smooth.mjs` after a build.
 * It scrolls through the whole world like a wheel does, and reads the time between frames and the main thread's work per frame from a trace.
 */
const site = resolve(import.meta.dirname, '..')
const port = 5313
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: site, env: { ...process.env, PORT: String(port) } })
await new Promise((r) => server.stdout.once('data', r))
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
const at = (list, p) => list.toSorted((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0
try {
  for (const [name, width, height] of [['laptop', 1440, 900], ['phone', 390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.goto(`http://localhost:${port}/`)
    await page.waitForTimeout(1500)
    if (name === 'laptop') console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'); return g?.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? 7937) }))
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    const events = []
    cdp.on('Tracing.dataCollected', (e) => events.push(...e.value))
    await cdp.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline'] } })
    const gaps = await page.evaluate(async () => {
      const gaps = []
      const far = document.documentElement.scrollHeight - innerHeight
      const start = performance.now()
      let last = start
      for (;;) {
        const now = await new Promise(requestAnimationFrame)
        gaps.push([now - last, scrollY / innerHeight])
        last = now
        const t = (now - start) / 14000
        if (t >= 1) return gaps.slice(2)
        scrollTo({ top: far * t, behavior: 'instant' })
      }
    })
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r))
    await cdp.send('Tracing.end')
    await done
    const tasks = events.filter((e) => e.name === 'RunTask' && e.dur).map((e) => e.dur / 1000)
    const by = {}
    for (const e of events) if (['FunctionCall', 'FireAnimationFrame', 'Layout', 'UpdateLayoutTree', 'Paint', 'PrePaint', 'Layerize', 'Commit'].includes(e.name) && e.dur) by[e.name] = (by[e.name] ?? 0) + e.dur / 1000
    const ms = gaps.map(([g]) => g)
    const slow = gaps.filter(([g]) => g > 34)
    console.log(`${name} ${width}x${height}, 4x slower: ${ms.length} frames, median ${at(ms, 0.5).toFixed(1)} ms, 95% under ${at(ms, 0.95).toFixed(1)} ms, longest ${Math.max(...ms).toFixed(1)} ms, over 34 ms: ${slow.length} ${slow.slice(0, 12).map(([g, s]) => `${g.toFixed(0)}@${s.toFixed(1)}`).join(' ')}`)
    console.log(`  tasks over 50 ms: ${tasks.filter((t) => t > 50).length}, longest ${Math.max(...tasks).toFixed(1)} ms;`, Object.entries(by).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', '))
    await page.close()
  }
} finally {
  await browser.close()
  server.kill()
}
