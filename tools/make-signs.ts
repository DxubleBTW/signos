/** Makes what the Teach page and the movement matcher come with, from the clips of `tools/accuracy`:
 * small videos of the avatar signing each command, and how its hands moved. Generated, not a person.
 * Run: npx tsx tools/make-signs.ts */
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { movesOf, packMoves, type Frame } from '@engine/moves'
import { CASES } from './accuracy/sentences'
import { pool } from './accuracy/shared'

const root = join(import.meta.dirname, '..')
const from = join(root, 'out/acc')
const to = join(root, 'resources/clips')
const tracked = JSON.parse(readFileSync(join(from, 'hands.json'), 'utf8')) as Record<string, Frame[]>
const listed = (JSON.parse(readFileSync(join(to, 'clips.json'), 'utf8')) as { id: string; title: string; teach?: boolean }[]).filter((c) => !c.teach)

const commands = CASES.filter((c) => c.want && tracked[`${c.id}.default-female`])
const signs = commands.flatMap((c) => {
  const moves = movesOf(tracked[`${c.id}.default-female`]!)
  return moves ? [{ sentence: c.text, moves: packMoves(moves) }] : []
})
writeFileSync(join(to, 'signs.json'), JSON.stringify(signs))
/** The same label as the other clips, on its own strip under the signer. */
const label = "scale=720:-2,pad=iw:ih+48:0:0:color=white,drawtext=fontfile='C\\:/Windows/Fonts/segoeui.ttf':text='Generated avatar, not a person':fontsize=26:fontcolor=0x14181B:x=(w-text_w)/2:y=h-38"
await pool(commands.filter((c) => !existsSync(join(to, `teach-${c.id}.mp4`))), 4, (c) =>
  promisify(execFile)('ffmpeg', ['-y', '-loglevel', 'error', '-threads', '2', '-i', join(from, 'clips', `${c.id}.default-female.mp4`), '-an', '-vf', label, '-r', '30', '-c:v', 'libx264', '-crf', '27', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(to, `teach-${c.id}.mp4`)])
)
/** A person who does not sign copied these two from the avatar, and SignOS knew them. */
const EASY = ['Copy this.', 'Make it louder.']
const length = (sentence: string) => (EASY.includes(sentence) ? 0 : (signs.find((s) => s.sentence === sentence)?.moves.length ?? Infinity))
const teach = commands.toSorted((a, b) => length(a.text) - length(b.text)).map((c) => ({ id: `teach-${c.id}`, title: c.text, teach: true }))
writeFileSync(join(to, 'clips.json'), `${JSON.stringify([...listed, ...teach], null, 2)}\n`)
console.log(`${signs.length} examples, ${teach.length} clips`)
