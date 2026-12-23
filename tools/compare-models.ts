/** Reads every synthetic clip with several recognition models over REST. Costs credits: about $0.40 for all.
 * Run: npx tsx --env-file=.env tools/compare-models.ts model [model ...] [clip-id ...] */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const API = 'https://api.sign-speak.com/v1'
const CLIPS = join(import.meta.dirname, '..', 'resources', 'clips')
const headers = { authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'content-type': 'application/json' }
const clips = JSON.parse(readFileSync(join(CLIPS, 'clips.json'), 'utf8')) as { id: string; title: string }[]

async function read(id: string, model: string): Promise<string> {
  const data = readFileSync(join(CLIPS, `${id}.mp4`)).toString('base64')
  const started = Date.now()
  let res = await fetch(`${API}/sign/translations`, { method: 'POST', headers, body: JSON.stringify({ model, input: { data, mime_type: 'video/mp4' } }) })
  let job: any = await res.json()
  while (job.status === 'queued' || job.status === 'in_progress') {
    await new Promise((r) => setTimeout(r, 700))
    job = await (await fetch(`${API}/sign/translations/${job.id}`, { headers })).json()
  }
  return job.status === 'completed' ? `${job.text}  (${((Date.now() - started) / 1000).toFixed(1)} s)` : JSON.stringify(job.error ?? job)
}

const models = process.argv.slice(2).filter((a) => a.startsWith('iris'))
const only = process.argv.slice(2).filter((a) => !a.startsWith('iris'))
await Promise.all(
  clips
    .filter((c) => !only.length || only.includes(c.id))
    .map(async (clip) => {
      const texts = await Promise.all(models.map((m) => read(clip.id, m)))
      console.log([clip.title, ...models.map((m, i) => `  ${m.padEnd(16)} ${texts[i]}`)].join('\n'))
    })
)
