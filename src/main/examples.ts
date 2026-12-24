import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { closest, movesOf, nearest, packMoves, unpackMoves, type Example } from '@engine/moves'
import { interpretWithRules } from '@engine/rules'
import { plain, tidy } from '@engine/text'
import type { HandPoints } from '@shared/media'

const MOST_SENTENCES = 100
const MOST_EACH = 3
const LONGEST_SENTENCE = 200

const FileSchema = z.array(
  z.object({
    sentence: z.string().min(1).max(LONGEST_SENTENCE),
    moves: z.array(z.array(z.array(z.number()).length(42)).max(2)).min(1).max(1000)
  })
)

function meaning(sentence: string): string {
  const known = interpretWithRules(sentence)
  return known?.kind === 'action' ? JSON.stringify(known.action).toLowerCase() : plain(sentence)
}
function load(file: string): Example[] {
  try {
    return FileSchema.parse(JSON.parse(readFileSync(file, 'utf8'))).map((e) => ({ sentence: e.sentence, means: meaning(e.sentence), moves: unpackMoves(e.moves) }))
  } catch {
    return []
  }
}

/**
 * How the user signs the sentences they taught, as points of the hands. It is kept on this PC and never sent.
 * `starters` is a file with examples that come with SignOS.
 */
export function createExamples(dir: string, starters: string) {
  mkdirSync(dir, { recursive: true })
  const file = join(dir, 'signs.json')
  const builtIn = load(starters)
  let mine = load(file)

  function keep(next: Example[]): void {
    mine = next
    if (!mine.length) return rmSync(file, { force: true })
    writeFileSync(`${file}.new`, JSON.stringify(mine.map((e) => ({ sentence: e.sentence, moves: packMoves(e.moves) }))))
    renameSync(`${file}.new`, file)
  }

  return {
    /** The sentence that was signed like this before. */
    match(hands: HandPoints[]): string | null {
      const moves = movesOf(hands)
      return moves && nearest(moves, [...mine, ...builtIn])
    },
    /** Sentences that the user may have meant, when `match` is not sure. */
    alike(hands: HandPoints[]): string[] {
      const moves = movesOf(hands)
      return moves ? closest(moves, [...mine, ...builtIn]) : []
    },
    /** False when the hands were not in view, or there are no words. */
    learn(words: string, hands: HandPoints[]): boolean {
      const sentence = tidy(words)
      const moves = movesOf(hands)
      if (!moves || !plain(sentence) || sentence.length > LONGEST_SENTENCE) return false
      const same = mine.filter((e) => plain(e.sentence) === plain(sentence))
      const others = mine.filter((e) => !same.includes(e))
      const names = [...new Set(others.map((e) => e.sentence))]
      const old = names.slice(0, Math.max(0, names.length - MOST_SENTENCES + 1))
      const first = same[0]?.sentence ?? sentence
      keep([...others.filter((e) => !old.includes(e.sentence)), ...same.slice(1 - MOST_EACH), { sentence: first, means: meaning(first), moves }])
      return true
    },
    /** Null forgets all of them. */
    forget(sentence: string | null): void {
      keep(sentence === null ? [] : mine.filter((e) => plain(e.sentence) !== plain(sentence)))
    },
    taught(): { sentence: string; times: number }[] {
      const times = new Map<string, number>()
      for (const { sentence } of mine) times.set(sentence, (times.get(sentence) ?? 0) + 1)
      return [...times].map(([sentence, n]) => ({ sentence, times: n }))
    }
  }
}
export type Examples = ReturnType<typeof createExamples>
