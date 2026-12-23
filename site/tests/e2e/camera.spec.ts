import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const file = resolve(import.meta.dirname, 'fake-camera.y4m')
test.skip(!existsSync(file), 'needs a fake camera file: npm run fake-camera')
test.use({ permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`] } })
test('starts only after the button, follows a hand, and stops', async ({ page }) => {
  const loaded: string[] = []
  page.on('request', (r) => loaded.push(new URL(r.url()).pathname))
  await page.goto('/')
  await page.waitForTimeout(800)
  expect(loaded.filter((p) => p.startsWith('/hands/'))).toEqual([])
  await page.getByRole('button', { name: 'Answer with your own thumb' }).click()
  await expect(page.locator('.mirror video')).toBeVisible({ timeout: 25_000 })
  await expect(page.locator('.mirror .trace path')).toHaveAttribute('d', /Q/, { timeout: 10_000 })
  await page.getByRole('button', { name: 'Turn the camera off' }).click()
  await expect(page.locator('.mirror')).toHaveCount(0)
})
