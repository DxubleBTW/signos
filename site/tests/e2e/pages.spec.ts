import { expect, test } from '@playwright/test'
import { strict } from './watch'

test('details: finding a command and running it', async ({ page }) => {
  strict(page)
  await page.goto('/details')
  await page.getByLabel('Find a command').fill('volume')
  await expect(page.locator('.line')).toHaveCount(2)
  await page.getByRole('button', { name: /Set the volume to 30/ }).press('Enter')
  await expect(page.locator('.bar[data-kind=question]').first()).toContainText('Set the volume to 30 percent?', { timeout: 6000 })
  await page.locator('.commands').getByRole('button', { name: /^Yes/ }).click()
  await expect(page.locator('.commands .bar')).toContainText('Volume is 30 percent.')
  await page.getByLabel('Find a command').fill('dance')
  await expect(page.locator('.nothing')).toContainText('No sample matches')
  await page.getByRole('button', { name: 'Show all' }).click()
  await page.getByRole('button', { name: 'Never runs' }).click()
  await expect(page.locator('.line')).toHaveCount(2)
  await page.locator('.line').first().click()
  await expect(page.locator('.commands .bar')).toContainText('nothing ran', { timeout: 6000 })
})

test('details: every try, and a movement that is taught once', async ({ page }) => {
  strict(page)
  await page.goto('/details')
  const kinds = (was: string) => page.locator(`.tries path[data-was=${was}]`)
  await expect(kinds('right')).toHaveCount(25)
  await expect(kinds('wrong')).toHaveCount(8)
  await page.getByRole('button', { name: 'Words and movement' }).click()
  await expect(kinds('right')).toHaveCount(48)
  await page.getByRole('button', { name: 'After one lesson' }).press('Enter')
  await expect(page.locator('.tries [role=status]')).toContainText('49 of 54 right (91%). 4 offered a wrong action. 1 offered nothing.')

  const teach = page.locator('.teach')
  /** A big Z, `x` and `y` away from the corner of the pad. */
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
  await expect(teach).toContainText('too short')
  await draw(40, 40, z)
  await expect(teach).toContainText('Learned.')
  await draw(200, 90, z)
  await expect(teach.locator('.bar')).toContainText('Show the desktop?')
  await teach.getByRole('button', { name: /^Yes/ }).click()
  await expect(teach.locator('.bar')).toContainText('Your desktop is showing.')
  await draw(100, 60, [[0, 90], [260, 90]])
  await expect(teach).toContainText('a different movement')
  await expect(teach.locator('.bar')).not.toContainText('?')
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
    await expect(teach).toContainText('a different movement')
    await teach.getByRole('button', { name: 'Draw it again for me' }).press('Enter')
    await teach.getByRole('button', { name: 'No', exact: true }).focus()
    await page.keyboard.press('Escape')
    await expect(teach.locator('.bar')).toContainText('Dropped. Nothing ran.')
    await teach.getByRole('button', { name: 'Forget it' }).press('Enter')
    await expect(teach.getByRole('button', { name: 'Draw one for me' })).toBeVisible()
    await page.close()
  }
})

test('details: stopping a wrong reading, waiting, privacy filter, practice install', async ({ page }) => {
  strict(page)
  await page.goto('/details')
  await expect(page.getByRole('heading', { name: /^The words alone miss half/ })).toBeVisible()
  await page.locator('.misread').getByRole('button', { name: 'No', exact: true }).click()
  await expect(page.locator('.misread')).toContainText('You caught it.')
  await page.getByRole('button', { name: 'Try again' }).click()
  await page.locator('.misread').getByRole('button', { name: /^Yes/ }).click()
  await expect(page.locator('.misread')).toContainText('It would have searched for the airport.')
  await page.getByRole('button', { name: 'Wait with me' }).click()
  await expect(page.locator('.wait')).toHaveAttribute('data-at', 'signing', { timeout: 3500 })
  await expect(page.locator('.wait')).toHaveAttribute('data-at', 'done', { timeout: 4000 })
  await expect(page.locator('.wait-clock')).toHaveText('4.5 s')
  await page.getByRole('button', { name: 'Stays on your PC' }).click()
  await expect(page.locator('.privacy tbody tr:visible')).toHaveCount(4)
  await page.getByRole('button', { name: 'More info' }).click()
  await page.getByRole('button', { name: 'Run anyway' }).click()
  await expect(page.locator('.smart')).toContainText('the SignOS installer opens now')
})

test('without scripts the words are there on every page', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/')
  for (const name of ['Use your computer in your own language', 'Sign to your webcam.', 'It can misread, so it asks first.', 'Now you drive.', 'Your turn.', 'Your hands. Your line.']) await expect(page.getByRole('heading', { name })).toBeVisible()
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
