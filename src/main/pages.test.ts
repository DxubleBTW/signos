import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { clipProblem, serveClip, servePage } from './pages'

let dir: string
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'signos-'))
  await mkdir(join(dir, 'pages'))
  await writeFile(join(dir, 'pages', 'overlay.html'), 'hi')
  await writeFile(join(dir, 'pages', 'hands.wasm'), 'w')
  await writeFile(join(dir, 'pages', 'hands.task'), 'm')
  await writeFile(join(dir, 'secret.html'), 'no')
  await writeFile(join(dir, 'a.mp4'), 'v')
})
afterAll(() => rm(dir, { recursive: true, force: true }))

it('serves its own pages with a strict policy', async () => {
  const r = await servePage(join(dir, 'pages'), 'signos://app/overlay.html?x=1')
  expect(r.status).toBe(200)
  expect(r.headers.get('content-security-policy')).toContain("default-src 'none'")
})
it.each(['signos://app/../secret.html', 'signos://app/%2e%2e%2fsecret.html', 'signos://app/..%5csecret.html', 'signos://app/%', 'signos://app/missing.html', 'signos://app/'])('refuses %s', async (url) => {
  expect((await servePage(join(dir, 'pages'), url)).status).toBe(404)
})
it('serves only video as a clip', async () => {
  expect((await serveClip(join(dir, 'a.mp4'))).status).toBe(200)
  expect((await serveClip(join(dir, 'secret.html'))).status).toBe(404)
  expect((await serveClip(null)).status).toBe(404)
})
it('refuses a clip that is too large, and says so', async () => {
  const clip = join(dir, 'a.mp4')
  expect(await clipProblem(clip)).toBeNull()
  await writeFile(clip, 'four')
  expect(await clipProblem(clip, 4)).toBeNull()
  expect(await clipProblem(clip, 3)).toBe('That video is larger than 200 MB. Pick a shorter one.')
  expect(await clipProblem(join(dir, 'gone.mp4'))).toMatch(/could not be opened/)
})
it('serves the hand tracking files, which the policy lets run', async () => {
  const wasm = await servePage(join(dir, 'pages'), 'signos://app/hands.wasm')
  expect(wasm.headers.get('content-type')).toBe('application/wasm')
  expect((await servePage(join(dir, 'pages'), 'signos://app/hands.task')).status).toBe(200)
  const policy = wasm.headers.get('content-security-policy')!
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval';")
  // Also keeps the tracker's usage reports from leaving the PC.
  expect(policy).toContain("connect-src 'self' https://api.sign-speak.com signos-clip:;")
  expect(policy).not.toContain("'unsafe-eval'")
})
