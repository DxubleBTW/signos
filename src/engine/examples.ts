import { z } from 'zod'
import type { HandPoints } from '@shared/media'
import { closest, movesOf, nearest, packMoves, unpackMoves, type Example } from './moves'
import { interpretWithRules } from './rules'
import { plain, tidy } from './text'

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
/** Takes what was in a file. Anything else than a list of examples is an empty list. */
export function readExamples(json: unknown): Example[] {
  const { data = [] } = FileSchema.safeParse(json)
  return data.map((e) => ({ sentence: e.sentence, means: meaning(e.sentence), moves: unpackMoves(e.moves) }))
}
export const writeExamples = (list: Example[]) => list.map((e) => ({ sentence: e.sentence, moves: packMoves(e.moves) }))

/** How the user signs the sentences they taught, next to the examples that come with SignOS. `save` gets the user's own ones after each change. */
export function createKnown({ builtIn, mine: before, save }: { builtIn: Example[]; mine: Example[]; save(mine: Example[]): void }) {
  let mine = before
  function keep(next: Example[]): void {
    mine = next
    save(next)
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
