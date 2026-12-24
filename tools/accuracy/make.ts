/** Makes the accuracy clips with Sign-Speak's avatars. About $0.013 each, and only the missing ones.
 * Run: npx tsx --env-file=.env tools/accuracy/make.ts tune|final|starters [take]. A second take is the same signer and sentence again.
 * `starters` is every command, signed by the default avatar: the examples that come with SignOS. */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CASES, CLIPS } from './sentences'
import { api, DIR, pool } from './shared'

const take = process.argv[3] ? `.t${process.argv[3]}` : ''
mkdirSync(DIR, { recursive: true })
const avatar = 'default-female'
const all = process.argv[2] === 'starters' ? CASES.filter((c) => c.want).map((c) => ({ ...c, avatar, clip: `${c.id}.${avatar}` })) : CLIPS.filter((c) => c.set === process.argv[2])
const todo = all.filter((c) => !existsSync(join(DIR, `${c.clip}${take}.mp4`)))
let seconds = 0
await pool(todo, 12, async (c) => {
  let job = await api('/sign/generations', { model: 'slg.3.md', input: { text: c.text }, avatar: c.avatar, size: '720p' })
  while (job.status === 'queued' || job.status === 'in_progress') {
    await new Promise((r) => setTimeout(r, 1500))
    job = await api(`/sign/generations/${job.id}`)
  }
  if (!job.output) return console.log('FAILED', c.clip, job.error?.code)
  writeFileSync(join(DIR, `${c.clip}${take}.mp4`), Buffer.from(await (await fetch(job.output.url)).arrayBuffer()))
  seconds += job.usage?.input_seconds ?? 0
})
console.log(`${todo.length} clips, ${seconds.toFixed(0)} s, about $${((seconds / 60) * 0.4).toFixed(2)}`)
