import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { LINES } from './src/lines'
import { captions, times, type Heard } from './src/time'

/** Prints the captions of the film as a subtitle file. It measures the recorded lines the way the film does. */
const spoken = LINES.map((_, i) => {
  const file = [`0${i + 1}`.slice(-2), `${i + 1}`].flatMap((n) => ['mp3', 'wav', 'm4a', 'ogg'].map((x) => `public/voice/${n}.${x}`)).find(existsSync)
  return file ? Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' })) : null
})
const heard: Heard[] = existsSync('public/voice/words.json') ? JSON.parse(readFileSync('public/voice/words.json', 'utf8')) : []
const clock = (s: number) => new Date(Math.round(s * 1000)).toISOString().slice(11, 23).replace('.', ',')
console.log(captions(times(spoken, heard)).map((c, i) => `${i + 1}\n${clock(c.from)} --> ${clock(c.to)}\n${c.text}\n`).join('\n'))
