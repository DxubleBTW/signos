import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Copies the synthetic test clips the page uses into public/media, which git ignores.
 * With ffmpeg it also cuts the avatar out of one clip, 20 pictures a second, so visitors can drag through the sign.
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

/** The clip's ground is one flat pale color, and its label is a strip below 510 px. The page writes the label out as text. */
const frames = resolve(out, 'frames')
mkdirSync(frames, { recursive: true })
const cut = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', resolve(out, 'close-notepad.mp4'), '-vf', 'fps=20,crop=720:510:0:0,colorkey=0xF3F8F3:0.055:0.03,format=yuva420p', '-c:v', 'libwebp', '-quality', '80', resolve(frames, '%02d.webp')], { stdio: 'inherit' })
console.log(cut.status === 0 ? 'avatar pictures written to public/media/frames' : 'ffmpeg is missing, so the page shows the hands without the avatar')
