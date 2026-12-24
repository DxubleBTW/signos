import { LINES } from './lines'

/** Works out when every scene, word and caption comes. Everything in the film asks this file, so a recording can move it all. */

export const FPS = 60
/** Quiet before the first word of a scene. */
const LEAD = 0.35

/** How long each character takes to say. Punctuation is a pause. */
const weight = (say: string): number[] => [...say].map((c, i) => (/[.!?]/.test(c) && i < say.length - 1 ? 7 : c === ',' ? 3.5 : /[“”]/.test(c) ? 0 : /\d/.test(c) ? 2.6 : /[A-Z]/.test(c) ? 1.4 : 1))
const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
/** Seconds that a calm speaker needs. */
const guess = (say: string) => sum(weight(say)) / 15.2

export interface Part {
  start: number
  end: number
  /** When the voice starts, and how long it talks. */
  voice: number
  talk: number
}
export interface Times {
  parts: Part[]
  length: number
  /** The second at which the words `phrase` of a line are said. */
  at(line: number, phrase: string, side?: 'start' | 'end'): number
}

/** Start and end of every word of a line, in seconds of its recording. Null where a word was not found. */
export type Heard = readonly (readonly [number, number] | null)[]

/** `spoken` has the length of each recorded line, or null where there is no recording yet. `heard` has its words, if someone listened for them. */
export function times(spoken: readonly (number | null)[], heard: readonly Heard[] = []): Times {
  const parts: Part[] = []
  let now = 0
  LINES.forEach((l, i) => {
    const talk = spoken[i] ?? guess(l.say)
    const long = Math.max(l.least ?? 0, LEAD + talk + (l.rest ?? 0.6))
    parts.push({ start: now, end: now + long, voice: now + LEAD, talk })
    now += long
  })
  return {
    parts,
    length: now,
    at(line, phrase, side = 'start') {
      const { say } = LINES[line]!
      const from = say.indexOf(phrase)
      if (from < 0) throw new Error(`Line ${line + 1} does not say "${phrase}".`)
      const p = parts[line]!
      // The word that holds the first or the last letter of the phrase.
      const word = say.slice(0, side === 'end' ? from + phrase.length : from + 1).split(' ').length - 1
      const known = spoken[line] != null && heard[line]?.[word]
      if (known) return p.voice + known[side === 'end' ? 1 : 0]
      const w = weight(say)
      return p.voice + (p.talk * sum(w.slice(0, side === 'end' ? from + phrase.length : from))) / sum(w)
    }
  }
}

export interface Caption {
  text: string
  from: number
  to: number
}
const MOST = 60
/** Cuts a line into captions of one row. It cuts after a sentence, then at a comma, then between words. */
export function captions(t: Times): Caption[] {
  return LINES.flatMap(({ say }, i) => {
    const pieces = say.match(/[^.!?]+[.!?]+”?\s*|[^.!?]+$/g)!.flatMap((s) => cut(s.trim()))
    // "SignOS." is short, so it stays with the sentence that follows.
    const rows = pieces.reduce<string[]>((all, p) => (all.length && all.at(-1)!.length < 10 ? [...all.slice(0, -1), `${all.at(-1)} ${p}`] : [...all, p]), [])
    return rows.map((text, n) => {
      const next = rows[n + 1]
      return { text, from: t.at(i, text), to: next ? t.at(i, next) : Math.min(t.parts[i]!.end, t.at(i, text, 'end') + 0.7) }
    })
  })
}
function cut(s: string): string[] {
  if (s.length <= MOST) return [s]
  const spots = [...s.matchAll(/ /g)].map((m) => m.index)
  const cost = (at: number) => Math.abs(at - s.length / 2) - (/[,:]/.test(s[at - 1]!) ? 16 : 0) + (/^(?:and|or|with|that|while|as|to|by|in|on|who) /.test(s.slice(at + 1)) ? -14 : 0)
  const at = spots.reduce((a, b) => (cost(b) < cost(a) ? b : a))
  return [...cut(s.slice(0, at)), ...cut(s.slice(at + 1))]
}
