import { expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8')

/**
 * The real contrast of a text: its color against the most common color in a picture of it.
 * axe reads CSS only. It cannot see the ribbon, which is drawn on a canvas, so it takes the paper behind it for the background.
 */
async function seenContrast(page: Page, selector: string): Promise<number> {
  const el = page.locator(selector).first()
  const text = await el.evaluate((e) => getComputedStyle(e).color)
  const picture = (await el.screenshot({ animations: 'allow' })).toString('base64')
  return page.evaluate(
    async ([data, ink]) => {
      const image = new Image()
      image.src = `data:image/png;base64,${data}`
      await image.decode()
      const c = document.createElement('canvas')
      ;[c.width, c.height] = [image.width, image.height]
      const ctx = c.getContext('2d')!
      ctx.drawImage(image, 0, 0)
      const px = ctx.getImageData(0, 0, c.width, c.height).data
      const count = new Map<string, number>()
      for (let i = 0; i < px.length; i += 4) {
        const k = `${px[i]},${px[i + 1]},${px[i + 2]}`
        count.set(k, (count.get(k) ?? 0) + 1)
      }
      const back = [...count].sort((a, b) => b[1] - a[1])[0]![0].split(',').map(Number)
      const light = (rgb: number[]) => {
        const [r, g, b] = rgb.slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
      }
      const [x, y] = [light(back), light(ink!.match(/[\d.]+/g)!.map(Number))].sort((p, q) => q - p)
      return (x! + 0.05) / (y! + 0.05)
    },
    [picture, text]
  )
}

/** Runs axe on the page as it is now. */
export async function check(page: Page, state: string): Promise<void> {
  await page.evaluate(axe)
  const found: { id: string; target: string; says: string }[] = await page.evaluate(async () => {
    const { violations } = await (window as any).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })
    return violations.flatMap((v: any) => v.nodes.map((n: any) => ({ id: v.id, target: n.target.join(' '), says: n.any[0]?.message ?? '' })))
  })
  const real: string[] = []
  for (const f of found) {
    if (f.id === 'color-contrast') {
      // Each scene is checked while the camera is on it.
      const inView = await page.locator(f.target).first().evaluate((e) => {
        const b = e.getBoundingClientRect()
        return b.bottom > 0 && b.right > 0 && b.top < innerHeight && b.left < innerWidth
      })
      if (!inView) continue
      const seen = await seenContrast(page, f.target)
      if (seen >= 4.5) continue
      f.says = `seen contrast ${seen.toFixed(2)}`
    }
    real.push(`${f.id}: ${f.target} ${f.says}`)
  }
  expect.soft(real, state).toEqual([])
}
