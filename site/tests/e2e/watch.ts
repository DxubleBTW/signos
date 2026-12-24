import { expect, type Page } from '@playwright/test'

/** Fails a test when the page logs an error, breaks its policy or asks another host for something. The hand tracker writes its notes as errors; they start with INFO. */
export function strict(page: Page, allowed: string[] = []): void {
  page.on('pageerror', (e) => expect.soft(String(e)).toBe(''))
  page.on('console', (m) => m.type() === 'error' && !m.text().startsWith('INFO: ') && expect.soft(m.text()).toBe(''))
  page.on('request', (r) => !/^(data|blob):/.test(r.url()) && expect.soft(['localhost:5312', ...allowed]).toContain(new URL(r.url()).host))
}
/** Opens the first page at one of its scenes, and waits until the camera is there. */
export async function at(page: Page, scene: string): Promise<void> {
  await page.goto(`/#${scene}`)
  await expect(page.locator(`#${scene}`)).toHaveAttribute('data-in', '')
  await page.waitForTimeout(500)
}
