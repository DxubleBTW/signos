import { expect, test, type Page } from '@playwright/test'

const card = (page: Page) => page.locator('.try .bar[data-kind=question]')
const result = (page: Page) => page.locator('.try .bar[data-kind=result]')
const chip = (page: Page, name: string) => page.locator('.chip', { hasText: new RegExp(`^${name}$`) })

/** Fails a test when the page logs an error, breaks its policy or asks another host for something. */
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (e) => expect.soft(String(e)).toBe(''))
  page.on('console', (m) => m.type() === 'error' && expect.soft(m.text()).toBe(''))
  page.on('request', (r) => !/^(data|blob):/.test(r.url()) && expect.soft(new URL(r.url()).host).toBe('localhost:5311'))
})

test('the story closes the window while the page scrolls, and opens it again on the way back', async ({ page }) => {
  await page.goto('/')
  const story = page.locator('.story')
  const to = async (step: number) => {
    await page.evaluate((n) => {
      const [track, pin] = [document.querySelector<HTMLElement>('.story-track')!, document.querySelector<HTMLElement>('.story-pin')!]
      scrollTo(0, (0.112 + ((n - 0.4) / 5) * 0.888) * (track.offsetHeight - pin.offsetHeight))
    }, step)
    await expect(story).toHaveAttribute('data-step', String(step))
  }
  await to(1)
  await expect(page.locator('.story .bar')).toHaveAttribute('data-kind', 'listening')
  await to(3)
  await expect(page.locator('.story .bar')).toContainText('Close Notepad?')
  await to(5)
  await expect(page.locator('.story .bar')).toContainText('Closed Shopping list - Notepad.')
  await expect(page.locator('.story .window')).toHaveCSS('opacity', '0')
  await to(2)
  await expect(page.locator('.story .window')).toHaveCSS('opacity', '1')
})

test('the keyboard alone can sign, answer, undo and say no, and never loses its place', async ({ page }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.locator('.skip')).toBeFocused()
  // Every stop has a visible outline.
  const focusOn = async (wanted: string) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      const at = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement
        const own = [el, el.nextElementSibling, el.parentElement].some((e) => e && (getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none'))
        const box = el.getBoundingClientRect()
        return { name: (el.getAttribute('aria-label') ?? el.innerText ?? '').trim(), tag: el.tagName, own, seen: box.bottom > (el.closest('.header') ? 0 : 64) && box.top < innerHeight }
      })
      expect.soft(at.own, `${at.tag} ${at.name} shows focus`).toBe(true)
      expect.soft(at.seen, `${at.tag} ${at.name} is in view`).toBe(true)
      if (at.name === wanted) return
    }
    throw new Error(`never reached ${wanted}`)
  }
  await focusOn('Close Notepad')
  await page.keyboard.press('Enter')
  await expect(card(page)).toContainText('Close Notepad?')
  await focusOn('Yes, close it')
  await page.keyboard.press('Enter')
  await expect(result(page)).toContainText('Closed Shopping list - Notepad.')
  await expect(page.locator('.try .stage-focus')).toBeFocused()

  await page.getByLabel('Or type a command').fill('open youtube')
  await page.keyboard.press('Enter')
  await expect(card(page)).toContainText('Runs in')
  await focusOn('No')
  await page.keyboard.press('Escape')
  await expect(result(page)).toContainText('Dropped. Nothing ran.')
  await expect(page.locator('.try p[role=status]')).toHaveText('Dropped. Nothing ran.')
})

test('tabbing back into the first screen brings it back into view', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Voice prompt, no speech' }).focus()
  await expect(page.locator('.story')).not.toHaveAttribute('data-step', '0')
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('button', { name: 'Try it on this page' })).toBeFocused()
  await expect(page.locator('.story')).toHaveAttribute('data-step', '0')
  await expect(page.locator('.hero-text')).toHaveCSS('opacity', '1')
})

test('a safe sentence runs by itself, and the switch makes it wait', async ({ page }) => {
  await page.goto('/')
  await chip(page, 'Search for the weather in Boston').click()
  await expect(card(page)).toContainText('Runs in')
  await expect(result(page)).toContainText('The search is open in your browser.', { timeout: 9000 })
  await page.locator('.try').getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.try .window[data-app=Chrome]')).toHaveCount(0)
  await page.getByLabel('Always wait for my Yes').click({ force: true })
  await chip(page, 'Search for the weather in Boston').click()
  await expect(card(page)).toContainText('Waits for your answer.')
})

test('the timer can be stopped, and the words can be changed', async ({ page }) => {
  await page.goto('/')
  await chip(page, 'Search for the weather in Boston').click()
  await page.locator('.try').getByRole('button', { name: 'Stop the timer' }).click()
  await expect(card(page)).toContainText('Waits for your answer.')
  await page.locator('.try').getByRole('button', { name: 'Change the words' }).click()
  await expect(page.getByLabel('Or type a command')).toBeFocused()
  await expect(page.getByLabel('Or type a command')).toHaveValue('Search for the weather in Boston')
})

test('the voice prompt gets nothing, and the same command in ASL opens Notepad', async ({ page }) => {
  await page.goto('/')
  const why = page.locator('.why')
  const notepad = why.locator('.window[data-app=Notepad]')
  // It plays by itself once it is in view.
  await why.locator('.why-show').scrollIntoViewIfNeeded()
  await expect(why.locator('.voice')).toContainText('Say a command')
  await expect(notepad).toHaveCount(0)
  await expect(why.locator('.voice')).toContainText('No speech came in. Nothing opened.')
  await expect(why.locator('.bar')).toContainText('Open Notepad?', { timeout: 9000 })
  await expect(notepad).toBeVisible({ timeout: 6000 })
  // The voice prompt never opens anything, however long it waits.
  await why.getByRole('button', { name: 'Voice prompt, no speech' }).click()
  await expect(notepad).toHaveCount(0)
  await expect(why.locator('p[role=status]')).toHaveText('No speech came in. Nothing opened.', { timeout: 5000 })
  await page.waitForTimeout(2500)
  await expect(notepad).toHaveCount(0)
  await why.getByRole('button', { name: 'The same command in ASL' }).click()
  await expect(why.locator('p[role=status]')).toContainText('Notepad is open.', { timeout: 9000 })
})

test('no video section and no empty share address while there is nothing to show', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('#demo')).toHaveCount(0)
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /\/share\.png$/)
  expect((await request.get('/share.png')).headers()['content-type']).toBe('image/png')
})

test('a sentence in the list runs on the desktop above', async ({ page }) => {
  await page.goto('/')
  await page.locator('.line', { hasText: 'Press Enter' }).first().click()
  await expect(card(page)).toContainText('Enter may send a message or submit a form.')
  await expect(page.locator('.try .stage')).toBeInViewport({ ratio: 0.5 })
})

test('the practice copy of the Windows message leads to Run anyway', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'More info' }).click()
  await page.getByRole('button', { name: 'Run anyway' }).click()
  await expect(page.locator('.smart')).toContainText('the SignOS installer opens now')
})

test('without motion nothing moves or sticks, and every step has its own picture', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'off')
  await expect(page.locator('.story-steps .stage')).toHaveCount(5)
  await expect(page.locator('.story-pin')).toHaveCSS('display', 'contents')
  // The voice section shows its end from the start, and its buttons still switch.
  await expect(page.locator('.why .window[data-app=Notepad]')).toBeVisible()
  await page.getByRole('button', { name: 'Voice prompt, no speech' }).click()
  await expect(page.locator('.why .window[data-app=Notepad]')).toHaveCount(0)
  await page.getByRole('button', { name: 'The same command in ASL' }).click()
  await expect(page.locator('.why .window[data-app=Notepad]')).toBeVisible()
  await chip(page, 'Close Notepad').click()
  await expect(card(page)).toBeVisible({ timeout: 500 })
  await page.locator('.try').getByRole('button', { name: 'Yes, close it' }).click()
  await expect(page.locator('.try .window')).toHaveCount(0)
  const moving = await page.evaluate(() => [document.getAnimations().length, [...document.querySelectorAll('video')].filter((v) => !v.paused).length])
  expect(moving).toEqual([0, 0])
  // The switch turns it on again, and the choice stays.
  await page.getByLabel('Motion').click({ force: true })
  await expect(page.locator('.story-pin')).toHaveCSS('position', 'sticky')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on')
  await page.close()
})

test('high contrast colors reach every icon and marker', async ({ browser }) => {
  const page = await browser.newPage({ forcedColors: 'active', colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  const dim = await page.evaluate(() => {
    const light = (c: string) => c.match(/\d+/g)!.slice(0, 3).reduce((sum, n) => sum + +n, 0) > 380
    const bad: string[] = []
    for (const e of document.querySelectorAll('main .icon, header .icon')) if (!e.closest('.tile, .chip') && !light(getComputedStyle(e).color)) bad.push(e.parentElement!.className + ' ' + e.parentElement!.textContent)
    for (const e of document.querySelectorAll('.where')) if (!light(getComputedStyle(e, '::before').backgroundColor)) bad.push(e.textContent!)
    return bad
  })
  expect(dim).toEqual([])
  await page.close()
})

test('without scripts the whole text is there', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'No Deaf person and no signer has tested SignOS' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Voice control needs speech. SignOS takes ASL.' })).toBeVisible()
  await expect(page.locator('.why blockquote')).toHaveCount(3)
  await expect(page.getByRole('heading', { name: 'The window closes' })).toBeVisible()
  await context.close()
})

for (const [width, height] of [[320, 568], [390, 844], [640, 360], [768, 1024], [1024, 768], [1920, 1080]] as const)
  test(`fits ${width} x ${height} without sideways scrolling or layout jumps`, async ({ browser }) => {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.addInitScript(() => {
      Object.assign(window, { jumps: 0 })
      new PerformanceObserver((l) => l.getEntries().forEach((e) => !(e as any).hadRecentInput && ((window as any).jumps += (e as any).value))).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto('/')
    await page.waitForTimeout(1500)
    expect(await page.evaluate(() => (window as any).jumps)).toBeLessThan(0.05)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    // Buttons are big enough for a finger.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('button, a[href], input')]
        .filter((e) => !e.closest('[aria-hidden=true]') && !e.matches('.skip, .window-x') && e.offsetParent)
        .map((e) => [e.innerText || e.getAttribute('aria-label') || e.id, e.getBoundingClientRect()] as const)
        .filter(([, r]) => r.width < 24 || r.height < 24)
        .map(([n, r]) => `${n} ${Math.round(r.width)}x${Math.round(r.height)}`)
    )
    expect(small).toEqual([])
    await page.close()
  })
