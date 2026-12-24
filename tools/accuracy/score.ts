/** Scores the kept readings with the app's own rules and Claude. Claude's answers are kept too.
 * Run: npx tsx --env-file=.env tools/accuracy/score.ts tune|final way [-v] */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { interpret } from '@engine/interpret'
import type { Action } from '@shared/actions'
import { createAskModel, readModelAnswer } from '../../server/src/claude'
import { CLIPS, isRight } from './sentences'
import { DIR } from './shared'

const [set, way, verbose] = process.argv.slice(2)
const load = (name: string) => (existsSync(join(DIR, '..', name)) ? JSON.parse(readFileSync(join(DIR, '..', name), 'utf8')) : {})
const readings = load(`read-${way!.replace(/[^\w.]/g, '_')}.json`) as Record<string, { text: string }>
const answers = load('claude.json') as Record<string, Action | null>
const ask = createAskModel(process.env.ANTHROPIC_API_KEY!)
const askClaude = async (s: string) => (s in answers ? answers[s]! : (answers[s] = readModelAnswer(await ask(s))))

const rows = await Promise.all(
  CLIPS.filter((c) => c.set === set && readings[c.clip]).map(async (c) => {
    const m = await interpret(readings[c.clip]!.text, { shortcuts: [], questionOpen: false, askClaude })
    const got = m.kind === 'action' ? m.action : null
    return { c, got, right: isRight(c.want, got), text: readings[c.clip]!.text }
  })
)
writeFileSync(join(DIR, '..', 'claude.json'), JSON.stringify(answers, null, 1))
const part = (r: typeof rows) => `${r.filter((x) => x.right).length} of ${r.length}`
console.log(`${way}: commands ${part(rows.filter((r) => r.c.want))}, not commands ${part(rows.filter((r) => !r.c.want))}, wrong offers ${rows.filter((r) => r.got && !r.right).length}`)
if (verbose) for (const r of rows.filter((x) => !x.right)) console.log(`  ${r.c.clip.padEnd(32)} "${r.text}" -> ${r.got ? JSON.stringify(r.got) : 'nothing'}`)
