import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

/** Takes the share picture (1200 x 630) from the first screen of the built page. Run `npm run build` before and after. */
const site = resolve(import.meta.dirname, '..')
const port = 5312
const server = spawn(process.execPath, ['scripts/serve.mjs'], { cwd: site, env: { ...process.env, PORT: String(port) } })
const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.goto(`http://localhost:${port}/`)
  await page.locator('.story .bar[data-kind=question]').waitFor()
  // The card needs a moment to grow.
  await page.waitForTimeout(900)
  await page.screenshot({ path: resolve(site, 'public/share.png') })
  console.log('public/share.png')
} finally {
  await browser.close()
  server.kill()
}
