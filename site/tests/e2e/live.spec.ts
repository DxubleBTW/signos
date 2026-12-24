import { expect, test, type Page } from '@playwright/test'
import { existsSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { resolve } from 'node:path'
import { check } from './check'
import { strict } from './watch'

/** The live page with a pretend server and a pretend Sign-Speak: a second WebRTC peer in the same page. Nothing leaves this PC and nothing costs money. */

const SERVER = 'https://signos.signos-app.workers.dev'
const CODE = 'test-code-123'
const camera = resolve(import.meta.dirname, 'fake-camera.y4m')
const hasClips = existsSync(resolve(import.meta.dirname, '../../dist/media/open-notepad.mp4'))
const loopback = stripTypeScriptTypes(readFileSync(resolve(import.meta.dirname, '../../../src/realtime/loopback.ts'), 'utf8')).replace(/^import .*$/gm, '').replace('export function', 'function')

test.use({
  permissions: ['camera'],
  viewport: { width: 1280, height: 800 },
  launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', ...(existsSync(camera) ? [`--use-file-for-fake-video-capture=${camera}`] : [])] }
})

type Say = { status: number; body: unknown }
const refuse = (status: number, code: string): Say => ({ status, body: { error: { code, message: 'x' } } })

/** Answers for the SignOS server. `asked` holds every request it got. */
async function mock(page: Page, answers: Record<string, Say> = {}) {
  const asked: { path: string; method: string; auth: string; body: string; url: string }[] = []
  await page.route(`${SERVER}/**`, async (route) => {
    const r = route.request()
    const path = new URL(r.url()).pathname
    const headers = { 'access-control-allow-origin': 'http://localhost:5312', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST' }
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const auth = (await r.headerValue('authorization')) ?? ''
    asked.push({ path, method: r.method(), auth, body: r.postData() ?? '', url: r.url() })
    const ok: Record<string, unknown> = {
      '/v1/status': { ok: true, sessionsLeftToday: 5 },
      '/v1/session': { clientSecret: 'mock-secret', expiresAt: Date.now() / 1000 + 600, iceServers: [], maxSeconds: 900, sessionsLeftToday: 4 },
      '/v1/calls': { ok: true },
      '/v1/calls/end': { ok: true },
      '/v1/interpret': { action: null }
    }
    const say = answers[path] ?? (auth === `Bearer ${CODE}` ? { status: 200, body: ok[path] } : refuse(401, 'bad_code'))
    await route.fulfill({ status: say.status, headers, json: say.body })
  })
  await page.addInitScript(`{
    ${loopback}
    const real = window.fetch.bind(window)
    const peer = loopbackFetch()
    window.calls = []
    window.fetch = (url, init) => {
      if (!String(url).startsWith('https://api.sign-speak.com/')) return real(url, init)
      window.calls.push([init?.method ?? 'GET', String(url)])
      return peer(url, init)
    }
  }`)
  return asked
}
async function enter(page: Page, code = CODE) {
  await page.goto('/live')
  await page.getByLabel('Access code').fill(code)
  await page.getByRole('button', { name: 'Check the code' }).click()
}
const ready = (page: Page) => expect(page.locator('.live-pc .bar')).toContainText('Sign a command', { timeout: 15_000 })
const sign = (page: Page, text: string) => page.evaluate((t) => void (window as any).mockSign(t), text)
const bar = (page: Page) => page.locator('.live-pc .bar')

test.beforeEach(({ page }) => strict(page, [new URL(SERVER).host]))

test('a wrong code is refused, and the right one is kept in this tab only', async ({ page }) => {
  // The browser itself notes the refused request.
  page.removeAllListeners('console')
  const asked = await mock(page)
  await enter(page, 'not-the-code')
  await expect(page.locator('.live-code')).toContainText('That access code is not right.')
  await page.getByLabel('Access code').fill(CODE)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Start with my camera' })).toBeVisible()
  expect(asked.every((a) => !a.url.includes('code'))).toBe(true)
  expect(page.url()).toBe('http://localhost:5312/live')
  expect(await page.evaluate(() => [JSON.stringify(localStorage).includes('test-code'), JSON.stringify(sessionStorage).includes('test-code'), document.cookie])).toEqual([false, true, ''])
  await page.reload()
  await expect(page.getByRole('button', { name: 'Start with my camera' })).toBeVisible()
  await page.getByRole('button', { name: 'Forget the code' }).click()
  await expect(page.getByLabel('Access code')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0)
})

test('sign, see the words, answer, and only the pretend desktop changes', async ({ page }) => {
  const asked = await mock(page)
  await enter(page)
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect(page.locator('.picture video')).toBeVisible()
  await ready(page)
  await sign(page, 'Close Notepad')
  await expect(bar(page)).toHaveAttribute('data-kind', 'listening', { timeout: 5000 })
  await expect(bar(page)).toContainText('Close Notepad?', { timeout: 10_000 })
  await expect(bar(page)).toContainText('Unsaved work in this window may be lost.')
  await expect(page.locator('.clip-avatar video')).toBeVisible()
  await check(page, 'live, asking')
  await page.locator('.live-pc').getByRole('button', { name: /^Yes/ }).click()
  await expect(page.locator('.live-pc .window')).toHaveCount(0)
  await sign(page, "don't open notepad")
  await expect(bar(page)).toHaveAttribute('data-kind', 'listening', { timeout: 6000 })
  await expect(bar(page)).toHaveAttribute('data-kind', 'result', { timeout: 10_000 })
  await expect(page.locator('.live-pc .window')).toHaveCount(0)
  await page.getByRole('button', { name: 'Stop', exact: true }).first().click()
  await expect(page.getByRole('button', { name: 'Start with my camera' })).toBeVisible()
  await expect.poll(() => asked.filter((a) => a.path === '/v1/calls/end').length).toBe(1)
  expect((await page.evaluate(() => (window as any).calls)).at(-1)[0]).toBe('DELETE')
})

test('a clip works without a camera, and says that it is synthetic', async ({ page }) => {
  test.skip(!hasClips, 'needs the test clips')
  await mock(page)
  await enter(page)
  await page.getByRole('button', { name: 'Open Notepad', exact: true }).click()
  await expect(page.locator('.picture-label')).toHaveText('Synthetic avatar clip')
  await ready(page)
  await sign(page, 'Open Notepad')
  await expect(bar(page)).toContainText('Open Notepad?', { timeout: 10_000 })
  await expect(bar(page)).not.toContainText('No0')
  await page.locator('.live-pc').getByRole('button', { name: 'No', exact: true }).press('Escape')
  await expect(bar(page)).not.toHaveAttribute('data-kind', 'question')
})

test('wrong words are put right by the movement, with the examples that come with the app', async ({ page }) => {
  test.skip(!hasClips || !existsSync(resolve(import.meta.dirname, '../../dist/media/signs.json')), 'needs the test clips')
  await mock(page)
  const examples = page.waitForResponse('**/media/signs.json')
  await enter(page)
  await page.getByRole('button', { name: 'Close Notepad', exact: true }).click()
  await examples
  await ready(page)
  // The clip repeats, so this is the avatar's real movement with words that mean nothing.
  await sign(page, 'Clothes in the notes')
  await expect(bar(page)).toContainText(/Close notepad\?|Did you mean/i, { timeout: 15_000 })
  const asked = (await bar(page).getAttribute('data-kind')) === 'question'
  if (!asked) await bar(page).getByRole('button', { name: 'Close Notepad' }).click()
  await expect(bar(page)).toContainText('Close Notepad?')
  if (asked) await expect(bar(page)).toContainText('Sign-Speak read “Clothes in the notes”')
  await expect(bar(page)).toContainText('Only runs if you answer Yes.')
  await check(page, 'live, known by its movement')
})

test('it waits in line, and hangs up when the tab is out of sight or closed', async ({ page }) => {
  const asked = await mock(page)
  await page.clock.install()
  await enter(page)
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect(bar(page)).toContainText(/line/i, { timeout: 15_000 })
  await expect.poll(async () => (await page.clock.runFor(300), bar(page).innerText()), { timeout: 15_000 }).toContain('Sign a command')
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { get: () => (window as any).away, configurable: true })
    ;(window as any).away = true
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.runFor(15_000)
  expect(asked.filter((a) => a.path === '/v1/calls/end')).toHaveLength(0)
  await page.clock.runFor(6_000)
  await expect(page.getByRole('alert')).toContainText('The call ended because this tab was out of sight.')
  await expect.poll(() => asked.filter((a) => a.path === '/v1/calls/end').length).toBe(1)

  await page.evaluate(() => ((window as any).away = false))
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect.poll(async () => (await page.clock.runFor(300), bar(page).innerText()), { timeout: 15_000 }).toContain('Sign a command')
  await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')))
  await expect.poll(() => asked.filter((a) => a.path === '/v1/calls/end').length).toBe(2)
})

test('it hangs up after three minutes without signing', async ({ page }) => {
  const asked = await mock(page)
  await page.clock.install()
  await enter(page)
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect.poll(async () => (await page.clock.runFor(300), bar(page).innerText()), { timeout: 15_000 }).toContain('Sign a command')
  await page.clock.fastForward(170_000)
  expect(asked.filter((a) => a.path === '/v1/calls/end')).toHaveLength(0)
  await page.clock.fastForward(12_000)
  await expect.poll(() => asked.filter((a) => a.path === '/v1/calls/end').length).toBe(1)
  await expect(page.getByRole('button', { name: 'Start with my camera' })).toBeVisible()
})

for (const [name, status, code, says] of [
  ['the budget is used up', 503, 'budget_reached', 'The shared budget for live tests is used up for now.'],
  ['the code has no sessions left', 429, 'daily_limit', 'This code has reached its limit for today.'],
  ['the service is busy', 503, 'busy', 'The service is busy. Try again in a moment.']
] as const)
  test(`it says so when ${name}`, async ({ page }) => {
    page.removeAllListeners('console')
    await mock(page, { '/v1/session': refuse(status, code) })
    await enter(page)
    await page.getByRole('button', { name: 'Start with my camera' }).click()
    await expect(page.getByRole('alert')).toContainText(says)
    await expect(page.getByRole('button', { name: 'Start with my camera' })).toBeVisible()
    await check(page, name)
  })

test('it says so when the camera is refused, and when the server is out of reach', async ({ page }) => {
  page.removeAllListeners('console')
  await mock(page)
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError'))
  })
  await enter(page)
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect(page.getByRole('alert')).toContainText('The browser did not open the camera.')
  await page.unroute(`${SERVER}/**`)
  await page.route(`${SERVER}/**`, (r) => r.abort())
  await page.getByRole('button', { name: 'Start with my camera' }).click()
  await expect(page.getByRole('alert')).toContainText('could not reach the SignOS server')
})

test('the page may talk to its own host, the SignOS server and Sign-Speak, and to nobody else', async ({ page }) => {
  page.removeAllListeners('console')
  page.removeAllListeners('request')
  await page.route(/^https:\/\//, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: 'ok' }))
  await page.goto('/live')
  const reach = (url: string) => page.evaluate((u) => fetch(u).then((r) => r.ok, () => false), url)
  expect(await reach(`${SERVER}/v1/x`)).toBe(true)
  expect(await reach('https://api.sign-speak.com/v1/x')).toBe(true)
  expect(await reach('https://example.com/')).toBe(false)
})
