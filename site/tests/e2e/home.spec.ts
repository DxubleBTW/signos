import { expect, test, type Page } from '@playwright/test'
import { at, strict } from './watch'

const says = (page: Page) => page.locator('.answer > [role=status]')
const pick = (page: Page, name: string) => page.locator('.picks').getByRole('button', { name, exact: true })
const answer = (page: Page, name: string | RegExp) => page.locator('.answer').getByRole('button', { name })
/** Which part of the page is at the top of the window. */
const top = (page: Page) => page.evaluate(() => [...document.querySelectorAll('main > section')].findLast((s) => s.getBoundingClientRect().top < innerHeight / 3)!.id)
test.beforeEach(({ page }) => strict(page))

test('scrolling goes through one command, and the buttons do what they say', async ({ page }) => {
  await at(page, 'top')
  for (const name of ['Use your computer in your own language', 'Sign it.', 'Check it.', 'Done.', 'Now you. Pick one.', 'Try it on your PC.']) await expect(page.getByRole('heading', { name })).toBeAttached()
  await page.mouse.move(700, 400)
  await page.mouse.wheel(0, 900)
  await expect.poll(() => top(page)).toBe('sign')
  await page.locator('body').press('End')
  await expect.poll(() => top(page)).toBe('end')
  await at(page, 'check')
  await page.locator('#check').getByRole('button', { name: 'Yes, close it' }).click()
  await expect.poll(() => top(page)).toBe('done')
  await at(page, 'check')
  await page.locator('#check').getByRole('button', { name: 'No' }).click()
  await expect.poll(() => top(page)).toBe('sign')
  await page.locator('body').press('Home')
  await expect.poll(() => top(page)).toBe('top')
  await page.getByRole('button', { name: 'Try it' }).click()
  await expect.poll(() => top(page)).toBe('try')
})

test('a safe command runs by itself after five seconds', async ({ page }) => {
  await at(page, 'try')
  await pick(page, 'Open YouTube').click()
  await expect(says(page)).toContainText('Open the website YouTube? Runs by itself in 5 seconds.', { timeout: 6000 })
  await expect(pick(page, 'Open YouTube')).toHaveAttribute('aria-pressed', 'true')
  await expect(says(page)).toContainText('Opened YouTube in your browser.', { timeout: 9000 })
  await expect(answer(page, 'No')).toHaveCount(0)
})

test('closing waits for a Yes, however long it takes', async ({ page }) => {
  await at(page, 'try')
  await pick(page, 'Close Notepad').click()
  await expect(says(page)).toContainText('Close Notepad? Choose Yes or No.', { timeout: 6000 })
  await page.waitForTimeout(6500)
  await expect(says(page)).toContainText('Close Notepad?')
  await answer(page, /^Yes/).click()
  await expect(says(page)).toContainText('Closed Shopping list - Notepad.')
})

test('No and Escape run nothing, and the focus stays in the answer', async ({ page }) => {
  await at(page, 'try')
  for (const way of ['button', 'key'] as const) {
    await pick(page, 'Close Notepad').press('Enter')
    await answer(page, 'No').waitFor({ timeout: 6000 })
    if (way === 'button') await answer(page, 'No').press('Enter')
    else await answer(page, 'No').press('Escape')
    await expect(says(page)).toContainText('Dropped. Nothing ran.')
    await expect(page.locator('.answer')).toBeFocused()
  }
})

test('“Don’t close Notepad” is not a command', async ({ page }) => {
  await at(page, 'try')
  await pick(page, 'Don’t close Notepad').click()
  await expect(says(page)).toContainText(/nothing ran/i, { timeout: 6000 })
  await expect(answer(page, /^Yes/)).toHaveCount(0)
})

test('your own command works, and one that nobody knows runs nothing', async ({ page }) => {
  await at(page, 'try')
  const own = page.getByLabel('Your own command')
  await own.fill('Please open the calculator')
  await own.press('Enter')
  await expect(says(page)).toContainText('Open calculator?', { timeout: 6000 })
  await own.fill('my cat is asleep')
  await own.press('Enter')
  await expect(says(page)).toContainText(/nothing ran/i, { timeout: 6000 })
  await own.fill('   ')
  await own.press('Enter')
  await expect(says(page)).toContainText(/nothing ran/i)
})

test('the apps can be picked up and thrown, and the page keeps its place', async ({ page }) => {
  await at(page, 'top')
  // The notepad is somewhere right of the words. The page says when the mouse is on something.
  const html = page.locator('html')
  const pickUp = async (): Promise<boolean> => {
    for (let y = 200; y < 700; y += 40)
      for (let x = 640; x < 1260; x += 40) {
        await page.mouse.move(x, y)
        await page.waitForTimeout(24)
        if ((await html.getAttribute('data-grab')) === null) continue
        // The pointer pushes an app a little. It has to be there still when that is over.
        await page.waitForTimeout(400)
        await page.mouse.move(x + 1, y)
        if ((await html.getAttribute('data-grab')) === null) continue
        await page.mouse.down()
        await page.mouse.move(x - 89, y + 60, { steps: 6 })
        if ((await html.getAttribute('data-held')) !== null) return true
        // The app floated away just before the press.
        await page.mouse.up()
      }
    return false
  }
  expect(await pickUp(), 'something to pick up').toBe(true)
  await page.mouse.up()
  await expect(html).not.toHaveAttribute('data-held', /.*/)
  expect(await page.evaluate(() => [scrollY, getSelection()!.toString()])).toEqual([0, ''])
})

test('the keyboard reaches everything in order, always in view and with a visible outline', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.world')).toHaveAttribute('data-ready', 'true', { timeout: 15_000 })
  const names: string[] = []
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab')
    await page.waitForTimeout(450)
    const on = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement
      if (el === document.body) return null
      const own = [el, el.nextElementSibling, el.parentElement].some((e) => e && (getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none'))
      const b = el.getBoundingClientRect()
      const over = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
      return { name: (el.getAttribute('aria-label') ?? el.innerText ?? '').trim().replace(/\s+/g, ' '), own, seen: b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth, free: el.matches('.skip') || !!over && (el.contains(over) || !over.closest('.header')) }
    })
    if (!on) break
    expect.soft(on.own, `${on.name} shows focus`).toBe(true)
    expect.soft(on.seen, `${on.name} is in view`).toBe(true)
    expect.soft(on.free, `${on.name} is not under the header`).toBe(true)
    names.push(on.name)
    if (on.name === 'Test results') break
  }
  let last = -1
  for (const name of ['Skip to the page', 'Live test', 'Try it', 'Yes, close it', 'No', 'Open YouTube', 'Your own command', 'Download for Windows', 'Test it in the browser', 'Privacy', 'Test results']) {
    const now = names.indexOf(name, last + 1)
    expect(now, `${name} after ${names[last]} in ${names.join(', ')}`).toBeGreaterThan(last)
    last = now
  }
})

test('without motion nothing moves, and everything still works', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  strict(page)
  await at(page, 'top')
  const picture = () => page.locator('.world').screenshot({ animations: 'allow' })
  const still = await picture()
  await page.waitForTimeout(900)
  expect((await picture()).equals(still), 'the scene stands still').toBe(true)
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  await page.getByRole('button', { name: 'Try it' }).click()
  await expect.poll(() => top(page)).toBe('try')
  await pick(page, 'Close Notepad').click()
  await expect(says(page)).toContainText('Close Notepad?', { timeout: 700 })
  await answer(page, /^Yes/).click()
  await expect(says(page)).toContainText('Closed Shopping list - Notepad.')
  // The switch turns it on again, and the choice stays.
  await page.getByLabel('Motion').click({ force: true })
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on')
  await page.close()
})

test('a computer without 3D gets the words and the buttons', async ({ page }) => {
  page.removeAllListeners('console')
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : (real as any).call(this, kind, ...rest)
    } as any
  })
  await page.goto('/#try')
  await page.waitForTimeout(1500)
  await expect(page.locator('.world')).not.toHaveAttribute('data-ready', /.*/)
  await pick(page, 'Close Notepad').click()
  await expect(says(page)).toContainText('Close Notepad?', { timeout: 6000 })
  await expect(says(page)).not.toHaveClass(/sr-only/)
  await answer(page, /^Yes/).click()
  await expect(says(page)).toContainText('Closed Shopping list - Notepad.')
})

test('the page takes nobody’s camera and plays no clip', async ({ page }) => {
  const loaded: string[] = []
  page.on('request', (r) => loaded.push(new URL(r.url()).pathname))
  await at(page, 'top')
  await page.locator('body').press('End')
  await page.waitForTimeout(800)
  expect(loaded.filter((p) => /^\/(hands|media)\//.test(p))).toEqual([])
  await expect(page.locator('video')).toHaveCount(0)
})
