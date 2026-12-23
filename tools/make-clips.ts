/**
 * Makes the test clips with Sign-Speak's avatar. They check that the parts work together, not how well real people are read.
 * Every clip gets a label burned in under the signer. Costs credits, so it only prints an estimate without --go.
 * Run: npx tsx --env-file=.env tools/make-clips.ts --go [id ...]
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const API = 'https://api.sign-speak.com/v1'
const OUT = join(import.meta.dirname, '..', 'resources', 'clips')
const DOLLARS_PER_MINUTE = 0.4

/** The first four read well every time, so the app offers those first. */
const CLIPS = [
  { id: 'open-notepad', text: 'Open Notepad.' },
  { id: 'volume-up', text: 'Turn the volume up.' },
  { id: 'close-notepad', text: 'Close Notepad.' },
  { id: 'do-not-close', text: "Don't close Notepad." },
  { id: 'search-weather', text: 'Search for the weather in Boston.' },
  { id: 'write-thanks', text: 'Write thank you for your help.' },
  { id: 'open-youtube', text: 'Open YouTube.' },
  { id: 'type-noon', text: 'Type see you at noon.' },
  { id: 'not-a-command', text: 'My sister is visiting next week.' },
  { id: 'yes', text: 'Yes.' },
  { id: 'no', text: 'No.' },
  { id: 'close-window', text: 'Close the window.' },
  { id: 'type-hello', text: 'Type hello.' },
  { id: 'no-cancel', text: 'No, cancel.' },
  { id: 'yes-please', text: 'Yes, please.' },
  { id: 'undo', text: 'Undo that.' },
  { id: 'email-sam', text: 'Write an email to Sam.' },
  { id: 'switch-chrome', text: 'Switch to Chrome.' },
  { id: 'open-calculator', text: 'Open the calculator.' }
]

/** The label sits on its own strip, so it never covers the hands. A short still goes on each end. */
export const LABEL_FILTER = [
  'tpad=start_mode=clone:start_duration=0.5:stop_mode=clone:stop_duration=0.5',
  'pad=iw:ih+64:0:0:color=white',
  "drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':text='Synthetic test clip, made with an avatar':fontsize=30:fontcolor=0x14181B:x=(w-text_w)/2:y=h-46",
  'scale=trunc(iw/2)*2:trunc(ih/2)*2'
].join(',')

function label(input: string, output: string): void {
  const encode = ['-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', input, '-an', '-vf', LABEL_FILTER, ...encode, output])
}

interface Job {
  id: string
  status: string
  output: { url: string } | null
  usage: unknown
  error?: { code: string }
}

async function api(path: string, body?: unknown): Promise<Job> {
  const res = await fetch(`${API}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${process.env.SIGN_SPEAK_API_KEY}`, 'content-type': 'application/json' },
    ...(body !== undefined && { body: JSON.stringify(body) })
  })
  const json = (await res.json()) as Job & { error?: { code: string; message: string } }
  if (!res.ok) throw new Error(`${res.status} ${json.error?.code}: ${json.error?.message}`)
  return json
}

const args = process.argv.slice(2)
if (args[0] === '--label') {
  label(args[1]!, args[2]!)
  process.exit(0)
}
const wanted = args.filter((a) => a !== '--go')
const todo = CLIPS.filter((c) => (wanted.length ? wanted.includes(c.id) : !existsSync(join(OUT, `${c.id}.mp4`))))
console.log(`${todo.length} clips to make, about $${((todo.length * 4 * DOLLARS_PER_MINUTE) / 60).toFixed(2)} at 4 seconds each.`)
if (!args.includes('--go')) process.exit(0)

mkdirSync(OUT, { recursive: true })
let seconds = 0
for (const clip of todo) {
  let job = await api('/sign/generations', { model: 'slg.3.md', input: { text: clip.text }, avatar: 'default-male', size: '720p' })
  while (job.status === 'queued' || job.status === 'in_progress') {
    await new Promise((r) => setTimeout(r, 1500))
    job = await api(`/sign/generations/${job.id}`)
  }
  if (job.status !== 'completed' || !job.output) throw new Error(`${clip.id}: ${job.status} ${job.error?.code}`)
  const raw = join(tmpdir(), `signos-${clip.id}.mp4`)
  writeFileSync(raw, Buffer.from(await (await fetch(job.output.url)).arrayBuffer()))
  label(raw, join(OUT, `${clip.id}.mp4`))
  const length = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', raw]))
  seconds += length
  console.log(clip.id, `${length.toFixed(1)} s`, JSON.stringify(job.usage))
}
writeFileSync(join(OUT, 'clips.json'), JSON.stringify(CLIPS.map(({ id, text }) => ({ id, title: text })), null, 2))
console.log(`${seconds.toFixed(1)} s of avatar, about $${((seconds / 60) * DOLLARS_PER_MINUTE).toFixed(2)}`)
