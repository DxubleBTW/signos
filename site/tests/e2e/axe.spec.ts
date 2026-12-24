import { test, type Page } from '@playwright/test'
import { at } from './watch'
import { check } from './check'

/** Opens everything that is folded away. */
const unfold = (page: Page) => page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))

for (const [width, height] of [[390, 844], [1440, 900]] as const)
  for (const motion of ['reduce', 'no-preference'] as const) {
    test(`axe finds nothing on the first page at ${width} px, motion ${motion}`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion })
      for (const part of ['top', 'sign', 'check', 'done', 'try', 'end']) {
        await at(page, part)
        await page.waitForTimeout(700)
        await check(page, part)
      }
      await at(page, 'try')
      await page.getByRole('button', { name: 'Close Notepad', exact: true }).click()
      await page.getByRole('button', { name: 'Yes, close it' }).last().waitFor()
      await check(page, 'try, asking')
      await page.close()
    })
    test(`axe finds nothing on the details and live pages at ${width} px, motion ${motion}`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion })
      await page.goto('/details')
      await page.waitForTimeout(900)
      await check(page, 'details')
      await page.getByRole('button', { name: 'More info' }).click()
      await page.getByRole('button', { name: 'Draw one for me' }).click()
      await page.getByRole('button', { name: 'Draw it again for me' }).click()
      await page.locator('.teach-ask').waitFor()
      await unfold(page)
      await page.waitForTimeout(400)
      await check(page, 'details, used')
      await page.goto('/live')
      await unfold(page)
      await page.waitForTimeout(700)
      await check(page, 'live, before the code')
      await page.close()
    })
  }
