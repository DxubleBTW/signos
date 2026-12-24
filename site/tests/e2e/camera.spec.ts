import { expect, test } from '@playwright/test'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { at, strict } from './watch'

const file = resolve(import.meta.dirname, 'fake-camera.y4m')
test.skip(!existsSync(file), 'needs a fake camera file: npm run fake-camera')
test.use({ permissions: ['camera'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`] } })
test('your hand takes the ribbon only after the button, and lets go again', async ({ page }) => {
  strict(page)
  const loaded: string[] = []
  page.on('request', (r) => loaded.push(new URL(r.url()).pathname))
  await at(page, 'hand')
  expect(loaded.filter((p) => p.startsWith('/hands/'))).toEqual([])
  await page.getByRole('button', { name: 'Use my camera' }).click()
  await expect(page.locator('#hand p[role=status]')).toHaveText('That is your hand.', { timeout: 25_000 })
  await page.getByRole('button', { name: 'Turn it off' }).click()
  await expect(page.getByRole('button', { name: 'Use my camera' })).toBeVisible()
})
