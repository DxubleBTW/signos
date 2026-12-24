import { test } from '@playwright/test'
import { at } from './watch'
import { check } from './check'

for (const [width, height] of [[390, 844], [1440, 900]] as const)
  for (const motion of ['reduce', 'no-preference'] as const) {
    test(`axe finds nothing on the first page at ${width} px, motion ${motion}`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion })
      for (const scene of motion === 'reduce' ? ['top', 'drive'] : ['top', 'sign', 'ask', 'drive', 'dont', 'hand', 'end']) {
        await at(page, scene)
        await page.waitForTimeout(900)
        await check(page, scene)
      }
      await page.close()
    })
    test(`axe finds nothing on the details and live pages at ${width} px, motion ${motion}`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion })
      await page.goto('/details')
      await page.waitForTimeout(1300)
      await check(page, 'details')
      await page.getByRole('button', { name: /^Close Notepad/ }).click()
      await page.locator('.commands .bar[data-kind=question]').waitFor()
      await page.getByRole('button', { name: 'More info' }).click()
      await page.locator('.misread').getByRole('button', { name: 'No', exact: true }).click()
      await page.waitForTimeout(500)
      await check(page, 'details, used')
      await page.goto('/live')
      await page.waitForTimeout(700)
      await check(page, 'live, before the code')
      await page.close()
    })
  }
