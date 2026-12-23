import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Copies the synthetic test clips the page uses into public/media, which git ignores.
 * Usage: npm run media -- <folder with the clips>. The default is ../resources/clips.
 */
const site = resolve(import.meta.dirname, '..')
const from = resolve(process.argv[2] ?? resolve(site, '../resources/clips'))
const out = resolve(site, 'public/media')
const clips = ['close-notepad', 'open-notepad', 'do-not-close', 'type-noon', 'search-weather', 'open-youtube', 'email-sam', 'switch-chrome', 'not-a-command', 'undo'].map((id) => `${id}.mp4`)
for (const clip of clips)
  if (!existsSync(resolve(from, clip))) {
    console.error(`${clip} is not in ${from}. Give the folder with the test clips.`)
    process.exit(1)
  }
mkdirSync(out, { recursive: true })
for (const clip of clips) copyFileSync(resolve(from, clip), resolve(out, clip))
console.log(`${clips.length} test clips copied to public/media`)
