/** Reads the accuracy clips over the upload path and keeps every reading, so nothing is paid for twice.
 * Run: [TAKE=2] npx tsx --env-file=.env tools/accuracy/read.ts tune|final way [way ...]   where way is model[@speed][+hint] */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { CLIPS } from './sentences'
import { api, DIR, pool } from './shared'

const HINT = 'A command to a Windows computer: open or close an app or window, search the web, type or write words, volume, scroll, email.'
const [set, ...ways] = process.argv.slice(2)
const take = process.env.TAKE ? `.t${process.env.TAKE}` : ''
const jobs = ways.flatMap((way) => CLIPS.filter((c) => c.set === set).map((c) => ({ way, clip: `${c.clip}${take}` })))
const file = (way: string) => join(DIR, '..', `read-${way.replace(/[^\w.]/g, '_')}.json`)
const kept = Object.fromEntries(ways.map((w) => [w, existsSync(file(w)) ? JSON.parse(readFileSync(file(w), 'utf8')) : {}])) as Record<string, Record<string, { text: string; confidence: number | null }>>

function video(clip: string, speed: number): Buffer {
  const from = join(DIR, `${clip}.mp4`)
  if (speed === 1) return readFileSync(from)
  const to = join(tmpdir(), `acc-${clip}-${speed}.mp4`)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', from, '-an', '-vf', `setpts=PTS/${speed}`, '-r', '30', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', to])
  return readFileSync(to)
}

await pool(jobs.filter((j) => !kept[j.way]![j.clip]), 12, async ({ way, clip }) => {
  const [, model, speed, hint] = /^([\w.]+)(?:@([\d.]+))?(\+hint)?$/.exec(way)!
  let job = await api('/sign/translations', { model, input: { data: video(clip, Number(speed ?? 1)).toString('base64'), mime_type: 'video/mp4' }, ...(hint && { hint: HINT }) })
  while (job.status === 'queued' || job.status === 'in_progress') {
    await new Promise((r) => setTimeout(r, 1000))
    job = await api(`/sign/translations/${job.id}`)
  }
  if (job.status !== 'completed') return console.log('FAILED', way, clip, job.error?.code)
  kept[way]![clip] = { text: job.text ?? '', confidence: job.confidence ?? null }
  writeFileSync(file(way), JSON.stringify(kept[way], null, 1))
})
for (const w of ways) console.log(w, Object.keys(kept[w]!).length)
