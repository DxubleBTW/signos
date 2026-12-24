/** Scores the second takes: words alone, with the examples that come with SignOS, and after teaching with the first takes.
 * Uses the app's own code. Claude's answers are kept, so nothing is paid for twice.
 * Run: npx tsx --env-file=.env tools/accuracy/taught.ts tune|final way [-v] */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { interpret } from '@engine/interpret'
import { interpretWithRules } from '@engine/rules'
import { movesOf, nearest, type Example, type Frame } from '@engine/moves'
import type { Action } from '@shared/actions'
import { createAskModel, readModelAnswer } from '../../server/src/claude'
import { CASES, CLIPS, isRight, type Case } from './sentences'
import { DIR } from './shared'

const [set, way, verbose] = process.argv.slice(2)
const load = (name: string) => (existsSync(join(DIR, '..', name)) ? JSON.parse(readFileSync(join(DIR, '..', name), 'utf8')) : {})
const readings = load(`read-${way!.replace(/[^\w.]/g, '_')}.json`) as Record<string, { text: string }>
const tracked = load('hands.json') as Record<string, Frame[]>
const answers = load('claude.json') as Record<string, Action | null>
const ask = createAskModel(process.env.ANTHROPIC_API_KEY!)
const askClaude = async (s: string) => (s in answers ? answers[s]! : (answers[s] = readModelAnswer(await ask(s))))

const example = (c: Case, clip: string): Example[] => {
  const moves = tracked[clip] && movesOf(tracked[clip])
  const known = interpretWithRules(c.text)
  return moves ? [{ sentence: c.text, moves, means: known?.kind === 'action' ? JSON.stringify(known.action).toLowerCase() : c.text }] : []
}
const commands = CASES.filter((c) => c.want)
/** Every command SignOS comes with, whichever set it is in, so this set competes with the other one. */
const starters = commands.flatMap((c) => example(c, `${c.id}.default-female`))
const clips = CLIPS.filter((c) => c.set === set)
const taughtBy = (avatar: string) => clips.filter((c) => c.want && c.avatar === avatar).flatMap((c) => example(c, c.clip))

const ways: Record<string, (avatar: string) => Example[]> = {
  'words alone': () => [],
  ...(set === 'final' && { 'with the examples of another signer': () => starters }),
  'after teaching each command once': taughtBy,
  ...(set === 'final' && { 'both': (a: string) => [...taughtBy(a), ...starters] })
}
for (const [name, known] of Object.entries(ways)) {
  const rows: { c: (typeof clips)[number]; text: string; got: Action | null; by: string; right: boolean }[] = []
  for (const c of clips) {
    const text = (readings[`${c.clip}.t2`] ?? readings[c.clip])?.text
    const hands = tracked[`${c.clip}.t2`]
    if (text === undefined || !hands) throw new Error(`no reading or no hands for ${c.clip}`)
    const moves = movesOf(hands)
    const examples = known(c.avatar)
    const m = await interpret(text, { shortcuts: [], questionOpen: false, askClaude, signedLike: moves && nearest(moves, examples) })
    const got = m.kind === 'action' ? m.action : null
    rows.push({ c, text, got, by: m.kind === 'action' ? m.by : '', right: isRight(c.want, got) })
  }
  const yes = rows.filter((r) => r.c.want)
  const no = rows.filter((r) => !r.c.want)
  const count = (r: typeof rows, f: (x: (typeof rows)[number]) => unknown) => r.filter(f).length
  console.log(`${name}: commands ${count(yes, (r) => r.right)} of ${yes.length} (${Math.round((count(yes, (r) => r.right) / yes.length) * 100)}%), wrong offers ${count(yes, (r) => r.got && !r.right)}, ordinary sentences left alone ${count(no, (r) => !r.got)} of ${no.length}, by movement ${count(yes, (r) => r.by === 'moves')}`)
  if (verbose) for (const r of rows.filter((x) => !x.right)) console.log(`    ${r.c.clip.padEnd(30)} "${r.text}" -> ${r.got ? `${r.by} ${JSON.stringify(r.got)}` : 'nothing'}`)
}
writeFileSync(join(DIR, '..', 'claude.json'), JSON.stringify(answers, null, 1))
