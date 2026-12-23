/**
 * Reads the synthetic clips over the upload path with different models, with and without a hint, to see what reads best.
 * Costs a few cents. Run: npx tsx --env-file=.env tools/try-hint.ts "iris.5.glance,iris.5.gaze" [clip-id ...]
 */
import { readFileSync } from 'node:fs'

const [models = 'iris.5.glance', ...only] = process.argv.slice(2)
const HINT = process.env.HINT ?? 'A command to a Windows computer, or a yes or no answer. Apps: Notepad, Calculator, Chrome. Websites: YouTube.'
const clips = (JSON.parse(readFileSync('resources/clips/clips.json', 'utf8')) as { id: string; title: string }[]).filter((c) => !only.length || only.includes(c.id))
const call = async (path: string, body?: unknown): Promise<any> => {
  const res = await fetch(`https://api.sign-speak.com/v1${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  })
  const json = await res.json()
  if (!res.ok) throw new Error(JSON.stringify(json).slice(0, 300))
  return json
}
const read = async (id: string, model: string, hint?: string) => {
  const began = Date.now()
  try {
    let job = await call('/sign/translations', { model, input: { data: readFileSync(`resources/clips/${id}.mp4`).toString('base64'), mime_type: 'video/mp4' }, ...(hint && { hint }) })
    while (!['completed', 'failed', 'cancelled'].includes(job.status) && Date.now() - began < 60_000) {
      await new Promise((r) => setTimeout(r, 300))
      job = await call(`/sign/translations/${job.id}`)
    }
    return `${job.text ?? job.status} (${((Date.now() - began) / 1000).toFixed(1)} s)`
  } catch (e) {
    return String(e)
  }
}
const ways = models.split(',').flatMap((m) => [[m, undefined], [m, HINT]] as const)
for (let i = 0; i < clips.length; i += 3)
  await Promise.all(
    clips.slice(i, i + 3).map(async (c) => {
      const lines = []
      for (const [m, hint] of ways) lines.push(`   ${m.slice(7)}${hint ? ' + hint' : ''}: ${await read(c.id, m, hint)}`)
      console.log([c.title, ...lines].join('\n'))
    })
  )
