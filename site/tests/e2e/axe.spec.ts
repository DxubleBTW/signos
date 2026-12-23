import { expect, test, type Page } from '@playwright/test'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')
const check = async (page: Page, state: string) => {
  await page.evaluate(axe)
  const found = await page.evaluate(async () => {
    const { violations } = await (window as any).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })
    return violations.map((v: any) => `${v.id}: ${v.nodes.map((n: any) => n.target.join(' ')).slice(0, 4).join(' | ')}`)
  })
  expect.soft(found, state).toEqual([])
}

for (const [width, height] of [[390, 844], [1440, 900]] as const)
  for (const motion of ['reduce', 'no-preference'] as const)
    test(`axe finds nothing at ${width} px, motion ${motion}`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: motion })
      await page.goto('/')
      await page.waitForTimeout(700)
      await check(page, 'first screen')
      await page.locator('.try .chip').first().click()
      await page.locator('.try .bar[data-kind=question]').waitFor()
      await page.waitForTimeout(600)
      await check(page, 'question')
      await page.locator('.try').getByRole('button', { name: 'Yes, close it' }).click()
      await page.waitForTimeout(600)
      await check(page, 'result')
      await page.getByRole('button', { name: 'More info' }).click()
      await page.locator('.end').getByRole('button', { name: 'No' }).click()
      await page.waitForTimeout(600)
      await check(page, 'end')
      await page.close()
    })
