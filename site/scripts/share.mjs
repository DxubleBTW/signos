import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/** Takes the share picture (1200 x 630) from the first screen of the built page. Run `npm run build` before and after. */
const site = resolve(import.meta.dirname, '..')
const port = 5314
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: site, env: { ...process.env, PORT: String(port) } })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, bypassCSP: true })
  await page.goto(`http://localhost:${port}/`)
  await page.addStyleTag({ content: '.top-ways, header > :not(:first-child) { visibility: hidden }' })
  // The hand follows the mouse along a big wave. It is no loop, so the page stays shut.
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    await page.mouse.move(1165 - 395 * t, 330 + 210 * Math.sin(t * 5.4 + 0.6) * (1 - t * 0.35))
    await page.waitForTimeout(12)
  }
  await page.waitForTimeout(120)
  await page.screenshot({ path: resolve(site, 'public/share.png') })
  console.log('public/share.png')
} finally {
  await browser.close()
  server.kill()
}
