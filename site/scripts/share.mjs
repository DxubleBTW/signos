import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/** Takes the share picture (1200 x 630) from the first screen of the built page. Run `npm run build` before and after. */
const site = resolve(import.meta.dirname, '..')
const port = 5314
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: site, env: { ...process.env, PORT: String(port) } })
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, bypassCSP: true })
  await page.goto(`http://localhost:${port}/`)
  await page.addStyleTag({ content: '.say-ways, .header-side { visibility: hidden }' })
  await page.locator('.world[data-ready]').waitFor()
  await page.waitForTimeout(4000)
  await page.screenshot({ path: resolve(site, 'public/share.png') })
  console.log('public/share.png')
} finally {
  await browser.close()
  server.kill()
}
