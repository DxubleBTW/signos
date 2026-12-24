import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Copies the synthetic test clips the page uses, and the examples of movement for the live test, into public/media, which git ignores.
 * Usage: npm run media -- <folder with the clips> [another folder]. The default is ../resources/clips.
 * `show-desktop` comes from the test clips of the movement matching, where it is called desktop-v2-subject-3.
 */
const site = resolve(import.meta.dirname, '..')
const folders = (process.argv.length > 2 ? process.argv.slice(2) : ['../resources/clips']).map((f) => (process.argv.length > 2 ? resolve(f) : resolve(site, f)))
const out = resolve(site, 'public/media')
const clips = ['close-notepad', 'open-notepad', 'do-not-close', 'type-noon', 'search-weather', 'open-youtube', 'email-sam', 'switch-chrome', 'not-a-command', 'undo', 'show-desktop'].map((id) => `${id}.mp4`).concat('signs.json')
const ALSO = { 'show-desktop.mp4': 'desktop-v2-subject-3.mp4' }
const found = clips.map((clip) => folders.flatMap((f) => [clip, ALSO[clip]].filter(Boolean).map((name) => resolve(f, name))).find(existsSync))
for (const [i, clip] of clips.entries())
  if (!found[i]) {
    console.error(`${clip} is not in ${folders.join(' or ')}. Give the folders with the test clips.`)
    process.exit(1)
  }
mkdirSync(out, { recursive: true })
for (const [i, clip] of clips.entries()) if (found[i] !== resolve(out, clip)) copyFileSync(found[i], resolve(out, clip))
console.log(`${clips.length} files copied to public/media`)
