import { expect, test } from '@playwright/test'
import { strict } from './watch'

test('details: every try, and a movement that is taught once', async ({ page }) => {
  strict(page)
  await page.goto('/details')
  const kinds = (was: string) => page.locator(`.tries path[data-was=${was}]`)
  const says = page.locator('.tries [role=status]')
  await expect(kinds('right')).toHaveCount(48)
  await expect(kinds('wrong')).toHaveCount(4)
  await expect(says).toContainText('89% right. 4 wrong. 2 did nothing.')
  await page.getByRole('button', { name: 'Words only' }).click()
  await expect(kinds('right')).toHaveCount(25)
  await expect(kinds('wrong')).toHaveCount(8)
  await page.getByRole('button', { name: 'After one lesson' }).press('Enter')
  await expect(says).toContainText('91% right. 4 wrong. 1 did nothing.')

  const teach = page.locator('.teach')
  /** A line, `x` and `y` away from the corner of the pad. */
  const draw = async (x: number, y: number, points: [number, number][]) => {
    await page.locator('.pad').evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
    const b = (await page.locator('.pad').boundingBox())!
    await page.mouse.move(b.x + x + points[0]![0], b.y + y + points[0]![1])
    await page.mouse.down()
    for (const [px, py] of points) await page.mouse.move(b.x + x + px, b.y + y + py, { steps: 8 })
    await page.mouse.up()
  }
  const z: [number, number][] = [[0, 0], [220, 0], [0, 180], [220, 180]]
  await draw(40, 40, [[0, 0], [8, 0]])
  await expect(teach).toContainText('Too short.')
  await draw(40, 40, z)
  await expect(teach).toContainText('Learned.')
  await draw(200, 90, z)
  await expect(teach).toContainText('It knows your line.')
  await expect(teach).toContainText('Show the desktop?')
  await teach.getByRole('button', { name: /^Yes/ }).click()
  await expect(teach).toContainText('It ran after your Yes.')
  await draw(100, 60, [[0, 90], [260, 90]])
  await expect(teach).toContainText('A different line, so nothing runs.')
  await expect(teach.getByRole('button', { name: /^Yes/ })).toHaveCount(0)
  // The button draws the visitor's own line, not one of ours.
  await teach.getByRole('button', { name: 'Draw it again for me' }).click()
  await expect(teach).toContainText('It knows your line.')
  await teach.getByRole('button', { name: 'Draw something else' }).click()
  await expect(teach).toContainText('A different line, so nothing runs.')
})

test('details: the same with the keyboard, with and without motion', async ({ browser }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const page = await browser.newPage({ reducedMotion })
    strict(page)
    await page.goto('/details')
    const teach = page.locator('.teach')
    await teach.getByRole('button', { name: 'Draw one for me' }).press('Enter')
    await expect(teach).toContainText('Learned.')
    await teach.getByRole('button', { name: 'Draw something else' }).press('Enter')
    await expect(teach).toContainText('A different line, so nothing runs.')
    await teach.getByRole('button', { name: 'Draw it again for me' }).press('Enter')
    await teach.getByRole('button', { name: 'No', exact: true }).focus()
    await page.keyboard.press('Escape')
    await expect(teach).toContainText('You said No, so nothing ran.')
    await teach.getByRole('button', { name: 'Forget it' }).press('Enter')
    await expect(teach.getByRole('button', { name: 'Draw one for me' })).toBeVisible()
    await page.close()
  }
})

test('details: the full story folds out, and the install practice works', async ({ page }) => {
  strict(page)
  await page.goto('/details')
  await expect(page.getByRole('heading', { name: '48 of 54 commands right.' })).toBeVisible()
  for (const s of ['Open Notepad', 'Click Reply asks first', 'Turn on live captions']) await expect(page.locator('#commands li', { hasText: s.replace(' asks first', '') }).first()).toHaveText(s)
  for (const [title, holds] of [['How we tested', '16 of 19 commands'], ['Everything that is stored or sent', 'Live camera picture'], ['What you need', 'Windows 11']] as const) {
    const more = page.locator('details', { has: page.getByText(title, { exact: true }) })
    await expect(more.getByText(holds).first()).toBeHidden()
    await more.locator('summary').press('Enter')
    await expect(more.getByText(holds).first()).toBeVisible()
  }
  await expect(page.locator('.privacy tbody tr:visible')).toHaveCount(9)
  await page.getByRole('button', { name: 'More info' }).click()
  await page.getByRole('button', { name: 'Run anyway' }).click()
  await expect(page.locator('.smart')).toContainText('the SignOS installer opens now')
})

test('without scripts the words are there on every page', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/')
  for (const name of ['Use your computer in your own language', 'Sign it.', 'Check it.', 'Done.', 'Now you. Pick one.', 'Try it on your PC.']) await expect(page.getByRole('heading', { name })).toBeVisible()
  await page.goto('/details')
  await expect(page.locator('.tries path')).toHaveCount(54)
  await expect(page.locator('.privacy tbody tr')).toHaveCount(9)
  await page.goto('/live')
  await expect(page.locator('.live-none')).toBeVisible()
  await context.close()
})

test('high contrast colors reach every icon and marker', async ({ browser }) => {
  for (const path of ['/', '/details', '/live']) {
    const page = await browser.newPage({ forcedColors: 'active', colorScheme: 'dark', reducedMotion: 'reduce' })
    await page.goto(path)
    const dim = await page.evaluate(() => {
      const light = (c: string) => c.match(/\d+/g)!.slice(0, 3).reduce((sum, n) => sum + +n, 0) > 380
      const bad: string[] = []
      for (const e of document.querySelectorAll('main .icon, header .icon')) if (!e.closest('.tile, .chip') && !light(getComputedStyle(e).color)) bad.push(e.parentElement!.className + ' ' + e.parentElement!.textContent)
      for (const e of document.querySelectorAll('.where')) if (!light(getComputedStyle(e, '::before').backgroundColor)) bad.push(e.textContent!)
      return bad
    })
    expect(dim, path).toEqual([])
    await page.close()
  }
})

for (const [width, height] of [[320, 568], [390, 844], [640, 360], [768, 1024], [1024, 768], [1920, 1080]] as const)
  for (const path of ['/', '/details', '/live'])
    test(`${path} fits ${width} x ${height} without sideways scrolling or layout jumps`, async ({ browser }) => {
      const page = await browser.newPage({ viewport: { width, height } })
      await page.addInitScript(() => {
        Object.assign(window, { jumps: 0 })
        new PerformanceObserver((l) => l.getEntries().forEach((e) => !(e as any).hadRecentInput && ((window as any).jumps += (e as any).value))).observe({ type: 'layout-shift', buffered: true })
      })
      await page.goto(path)
      await page.waitForTimeout(1200)
      expect(await page.evaluate(() => (window as any).jumps)).toBeLessThan(0.05)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      // The header is fixed, so the page does not get wider when it is cut off.
      expect(await page.evaluate(() => document.querySelector('.header-side')!.getBoundingClientRect().right)).toBeLessThanOrEqual(width)
      // Buttons are big enough for a finger.
      const small = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('button, a[href], input')]
          .filter((e) => !e.closest('[aria-hidden=true], p, figcaption') && !e.matches('.skip, .window-x') && e.offsetParent)
          .map((e) => [e.innerText || e.getAttribute('aria-label') || e.id, e.offsetWidth, e.offsetHeight] as const)
          .filter(([, w, h]) => w < 24 || h < 24)
          .map(String)
      )
      expect(small).toEqual([])
      await page.close()
    })
