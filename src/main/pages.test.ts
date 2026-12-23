import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { serveClip, servePage } from './pages'

let dir: string
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'signos-'))
  await mkdir(join(dir, 'pages'))
  await writeFile(join(dir, 'pages', 'overlay.html'), 'hi')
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
