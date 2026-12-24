import { expect, test, type Page } from '@playwright/test'
import { at, strict } from './watch'

const question = (page: Page, scene: string) => page.locator(`#${scene} .bar[data-kind=question]`)
const result = (page: Page, scene: string) => page.locator(`#${scene} .bar[data-kind=result]`)
const middle = async (page: Page, what: string) => {
  const b = (await page.locator(what).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2, ...{ w: b.width, h: b.height } }
}
test.beforeEach(({ page }) => strict(page))

test.describe('1. a loop opens the page', () => {
  test('drawn with the mouse, and the line comes back at the end', async ({ page }) => {
    await page.goto('/')
    await page.waitForTimeout(500)
    await page.mouse.move(980, 300)
    await page.mouse.down()
    for (let i = 0; i <= 40; i++) await page.mouse.move(860 + Math.cos((i / 40) * 6.6) * 120, 300 + Math.sin((i / 40) * 6.6) * 120)
    await page.mouse.up()
    await expect(page.locator('#sign')).toHaveAttribute('data-in', '', { timeout: 6000 })
    await page.evaluate(() => (location.hash = 'end'))
    await expect(page.locator('#end-title')).toHaveText('This is your line.')
  })
  test('with Start from the keyboard', async ({ page }) => {
    await page.goto('/')
    const start = page.getByRole('button', { name: 'Start' })
    for (let i = 0; i < 12 && !(await start.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
    await expect(start).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('#sign')).toHaveAttribute('data-in', '', { timeout: 6000 })
  })
  test('a mouse that only passes by does not', async ({ page }) => {
    await page.goto('/')
    for (let i = 0; i < 40; i++) await page.mouse.move(200 + i * 25, 300 + Math.sin(i / 3) * 60)
    await page.waitForTimeout(700)
    expect(await page.evaluate(() => scrollY)).toBe(0)
  })
})

test('2. the knob moves the avatar through the sign, by hand and by key', async ({ page }) => {
  await at(page, 'sign')
  const knob = page.getByRole('slider', { name: 'Move through the sign' })
  const from = await middle(page, '#sign .knob')
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(1390, from.y, { steps: 12 })
  await expect(knob).toHaveAttribute('aria-valuetext', 'The word is Notepad')
  await page.mouse.move(400, from.y, { steps: 12 })
  await expect(knob).toHaveAttribute('aria-valuetext', 'Before the first word')
  await page.mouse.up()
  await knob.focus()
  await page.keyboard.press('End')
  await expect(knob).toHaveAttribute('aria-valuenow', '100')
  await page.keyboard.press('Home')
  await expect(knob).toHaveAttribute('aria-valuenow', '0')
  await page.keyboard.press('ArrowRight')
  await expect(knob).not.toHaveAttribute('aria-valuenow', '0')
  await expect(page.locator('#sign .label')).toHaveText('Synthetic avatar clip')
})

test.describe('3. hold Yes', () => {
  test('a hold of one second shows the desktop, a short one does not', async ({ page }) => {
    await at(page, 'ask')
    await question(page, 'ask').waitFor()
    await expect(question(page, 'ask')).toContainText('Sign-Speak read “Let me show you the table.”')
    await page.waitForTimeout(500)
    const yes = await middle(page, '#ask .yes')
    await page.mouse.move(yes.x, yes.y)
    await page.mouse.down()
    await page.waitForTimeout(550)
    await page.mouse.up()
    await page.waitForTimeout(400)
    await expect(question(page, 'ask')).toBeVisible()
    await page.mouse.down()
    await expect(result(page, 'ask')).toContainText('Your desktop is showing.', { timeout: 2500 })
    await page.mouse.up()
    await expect(page.locator('#ask .window')).toHaveCount(0)
    await page.getByRole('button', { name: 'Ask again' }).click()
    await expect(page.locator('#ask .window')).toHaveCount(1)
  })
  test('Enter says yes, Escape says no', async ({ page }) => {
    await at(page, 'ask')
    await question(page, 'ask').waitFor()
    await page.locator('#ask').getByRole('button', { name: 'No', exact: true }).focus()
    await page.keyboard.press('Escape')
    await expect(result(page, 'ask')).toContainText('Dropped. Nothing ran.')
    await page.getByRole('button', { name: 'Ask again' }).press('Enter')
    await question(page, 'ask').waitFor()
    await page.locator('#ask').getByRole('button', { name: 'Yes, press it' }).press('Enter')
    await expect(result(page, 'ask')).toContainText('Your desktop is showing.')
  })
})

test.describe('4. throw a sentence', () => {
  test('at the desktop, and it runs there', async ({ page }) => {
    await at(page, 'drive')
    const tile = await middle(page, '#drive .tile-word:nth-child(1)')
    const pc = await middle(page, '#drive .pc')
    await page.mouse.move(tile.x, tile.y)
    await page.mouse.down()
    await page.mouse.move(pc.x, pc.y, { steps: 6 })
    await page.mouse.up()
    await expect(question(page, 'drive')).toContainText('Open the website YouTube?', { timeout: 6000 })
    // A safe command runs by itself after five seconds.
    await expect(result(page, 'drive')).toContainText('YouTube', { timeout: 9000 })
    await expect(page.locator('#drive .window[data-app=Chrome]')).toBeVisible()
  })
  test('a tile that is dropped too early springs back', async ({ page }) => {
    await at(page, 'drive')
    const tile = await middle(page, '#drive .tile-word:nth-child(2)')
    await page.mouse.move(tile.x, tile.y)
    await page.mouse.down()
    await page.mouse.move(tile.x + 40, tile.y - 30, { steps: 5 })
    await page.waitForTimeout(150)
    await page.mouse.up()
    await expect.poll(async () => Math.round((await middle(page, '#drive .tile-word:nth-child(2)')).x - tile.x), { timeout: 5000 }).toBe(0)
    await expect(page.locator('#drive .bar')).toHaveAttribute('data-kind', 'idle')
  })
  test('with the keyboard', async ({ page }) => {
    await at(page, 'drive')
    await page.getByRole('button', { name: 'Close Notepad' }).press('Enter')
    await expect(question(page, 'drive')).toContainText('Close Notepad?', { timeout: 6000 })
  })
})

test('5. pulling Don’t out makes it a question, and putting it back ties the knot again', async ({ page }) => {
  await at(page, 'dont')
  const word = page.getByRole('button', { name: 'Don’t' })
  const bar = page.locator('#dont .bar')
  await expect(bar).toContainText('Not a command. Nothing runs.')
  const b = await middle(page, '#dont .dont')
  await page.mouse.move(b.x, b.y)
  await page.mouse.down()
  await page.mouse.move(b.x + 160, b.y + 220, { steps: 8 })
  await page.mouse.up()
  await expect(bar).toContainText('Close Notepad?')
  await expect(word).toHaveAttribute('aria-pressed', 'false')
  await word.press('Enter')
  await expect(bar).toContainText('Not a command. Nothing runs.')
  await word.press('Space')
  await expect(page.locator('#dont p[role=status]')).toContainText('SignOS asks before it closes Notepad')
})

test('6. the hand follows the mouse and the arrow keys', async ({ page }) => {
  await at(page, 'hand')
  // Where the ink of the drawn hand is.
  const ink = () =>
    page.locator('#hand canvas').evaluate((c: HTMLCanvasElement) => {
      const { data, width } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
      let [n, x] = [0, 0]
      for (let i = 0; i < data.length; i += 4 * 97) if (data[i + 3]! > 200 && data[i]! < 40 && data[i + 1]! < 40 && data[i + 2]! < 60) ((n += 1), (x += (i / 4) % width))
      return x / n / width
    })
  await page.mouse.move(1180, 300, { steps: 5 })
  await expect.poll(async () => (await page.mouse.move(1180, 301), await page.mouse.move(1180, 300), ink()), { timeout: 5000 }).toBeGreaterThan(0.72)
  await page.locator('#hand canvas').focus()
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('ArrowLeft')
    await page.waitForTimeout(60)
  }
  await expect.poll(ink, { timeout: 2500 }).toBeLessThan(0.66)
})

test('7. the line closes around Download, and a new drawing takes its place', async ({ page }) => {
  await at(page, 'end')
  await expect(page.locator('#end').getByRole('link', { name: 'Download for Windows' })).toHaveAttribute('href', /SignOS-Setup/)
  await page.getByRole('button', { name: 'Draw it again' }).press('Enter')
  await page.mouse.move(1000, 300)
  await page.mouse.down()
  for (let i = 0; i < 30; i++) await page.mouse.move(1000 + Math.cos(i / 4) * 90, 300 + Math.sin(i / 4) * 60)
  await page.mouse.up()
  await expect(page.locator('#end-title')).toHaveText('This is your line.')
  await page.getByRole('link', { name: 'Try the live test' }).click()
  await expect(page).toHaveURL(/\/live$/)
})

test('the ribbon is one thing: every scene shows some of it', async ({ page }) => {
  for (const scene of ['sign', 'ask', 'drive', 'dont', 'hand']) {
    await at(page, scene)
    await page.waitForTimeout(1200)
    const blue = await page.locator(scene === 'hand' ? '#hand canvas' : 'canvas.thread').evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
      let n = 0
      for (let i = 0; i < data.length; i += 4 * 53) if (data[i + 2]! > 200 && data[i]! < 40 && data[i + 3]! > 200) n++
      return n / (data.length / (4 * 53))
    })
    expect(blue, scene).toBeGreaterThan(0.01)
  }
})

test('the page scrolls like any page: wheel, keys, and back', async ({ page }) => {
  await page.goto('/')
  await page.locator('body').press('End')
  await expect(page.locator('#end')).toHaveAttribute('data-in', '', { timeout: 6000 })
  await page.locator('body').press('Home')
  await expect(page.locator('#top')).toHaveAttribute('data-in', '', { timeout: 6000 })
  await page.mouse.move(700, 400)
  await page.mouse.wheel(0, 1260)
  await expect(page.locator('#sign')).toHaveAttribute('data-in', '', { timeout: 6000 })
})

test('the keyboard reaches everything in order, always in view and with a visible outline', async ({ page }) => {
  await page.goto('/')
  await page.waitForTimeout(400)
  const names: string[] = []
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab')
    await page.waitForTimeout(60)
    const on = await page.evaluate(async () => {
      // The camera moves with the next picture.
      for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame)
      const el = document.activeElement as HTMLElement
      if (el === document.body) return null
      const own = [el, el.nextElementSibling, el.parentElement].some((e) => e && (getComputedStyle(e).outlineStyle !== 'none' || getComputedStyle(e).boxShadow !== 'none'))
      const b = el.getBoundingClientRect()
      return { name: (el.getAttribute('aria-label') ?? el.innerText ?? '').trim().replace(/\s+/g, ' '), own, seen: b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth }
    })
    if (!on) break
    expect.soft(on.own, `${on.name} shows focus`).toBe(true)
    expect.soft(on.seen, `${on.name} is in view`).toBe(true)
    names.push(on.name)
    if (on.name === 'Test results') break
  }
  let last = -1
  for (const name of ['Skip to the page', 'Live test', 'Start', 'Move through the sign', 'Open YouTube', 'Don’t', 'Use my camera', 'Download for Windows', 'Try the live test', 'Privacy']) {
    const now = names.indexOf(name, last + 1)
    expect(now, `${name} after ${names[last]} in ${names.join(', ')}`).toBeGreaterThan(last)
    last = now
  }
})

test('without motion: a plain column, nothing moves, and every piece still works', async ({ browser }) => {
  const page = await browser.newPage({ reducedMotion: 'reduce' })
  strict(page)
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-world', 'off')
  await expect(page.locator('.thread-still path').first()).toHaveAttribute('d', /\d/)
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.locator('#sign')).toHaveAttribute('data-in', '')
  await page.getByRole('slider', { name: 'Move through the sign' }).press('End')
  await expect(page.getByRole('slider')).toHaveAttribute('aria-valuenow', '100')
  await page.locator('#ask').scrollIntoViewIfNeeded()
  await page.locator('#ask').getByRole('button', { name: 'Yes, press it' }).click()
  await expect(result(page, 'ask')).toContainText('Your desktop is showing.')
  await page.getByRole('button', { name: 'Open YouTube' }).click()
  await expect(question(page, 'drive')).toBeVisible({ timeout: 700 })
  await page.getByRole('button', { name: 'Don’t' }).click()
  await expect(page.locator('#dont .bar')).toContainText('Close Notepad?')
  await page.locator('#end').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => [document.getAnimations().length, [...document.querySelectorAll('video')].filter((v) => !v.paused).length])).toEqual([0, 0])
  // The switch turns it on again, and the choice stays.
  await page.getByLabel('Motion').click({ force: true })
  await expect(page.locator('html')).toHaveAttribute('data-world', 'on')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'on')
  await page.close()
})
