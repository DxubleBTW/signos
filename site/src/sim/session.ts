import type { Action } from '@shared/actions'
import { readAnswer } from '@engine/answers'
import { describeAction } from '@engine/describe'
import { interpretWithRules } from '@engine/rules'
import { assess } from '@engine/safety'
import { front, run, START, type Desktop } from './desktop'

/** One sentence at a time, from words to a finished action. The reading and the safety rules are the app's own code. */

export const WAIT_SECONDS = 5

export interface Offer {
  action: Action
  question: string
  warnings: string[]
  needsYes: boolean
  /** Seconds until it runs. Null waits for an answer. */
  left: number | null
}
export interface Session {
  desktop: Desktop
  sentence: string
  /** What Sign-Speak read, when SignOS knew the sentence by its movement instead. */
  heard: string | null
  /** How many words have arrived. */
  shown: number
  offer: Offer | null
  result: { ok: boolean; message: string } | null
  /** The setting "always wait for my Yes". */
  alwaysAsk: boolean
}
export type Event =
  | { type: 'sign'; sentence: string; heard?: string; atOnce: boolean }
  | { type: 'word' }
  | { type: 'second' }
  | { type: 'answer'; yes: boolean }
  /** "Stop the timer": it waits for an answer from now on. */
  | { type: 'hold' }
  | { type: 'stop' }
  | { type: 'undo' }
  /** The visitor pressed the X of a window. */
  | { type: 'close'; window: string }
  | { type: 'alwaysAsk'; on: boolean }
  | { type: 'reset' }

export const FRESH: Session = { desktop: START, sentence: '', heard: null, shown: 0, offer: null, result: null, alwaysAsk: false }

export const wordsOf = (s: string): string[] => s.trim().split(/\s+/).filter(Boolean)
/** The words that arrive while the clip plays. */
export const heardOf = (s: Session): string => s.heard ?? s.sentence
export const reading = (s: Session): boolean => s.sentence !== '' && !s.offer && !s.result

function think(s: Session): Session {
  const end = (message: string): Session => ({ ...s, offer: null, result: { ok: false, message } })
  const read = readAnswer(s.sentence) === null ? interpretWithRules(s.sentence) : { kind: 'unclear' as const, reason: 'not_a_command' as const }
  if (!read) return end('The rules do not know this sentence. The app would ask Claude. This page does not, so nothing ran.')
  if (read.kind !== 'action') return end('This does not look like something SignOS can do, so nothing ran.')
  const target = front(s.desktop)?.title ?? null
  const { needsYes, warnings } = assess(read.action, { by: s.heard === null ? read.by : 'moves', targetWindow: target })
  const { question } = describeAction(read.action, target)
  return { ...s, offer: { action: read.action, question, warnings, needsYes, left: needsYes || s.alwaysAsk ? null : WAIT_SECONDS } }
}

function finish(s: Session): Session {
  if (!s.offer) return s
  const { ok, message, desktop } = run(s.desktop, s.offer.action)
  return { ...s, desktop, offer: null, result: { ok, message } }
}
const drop = (s: Session): Session => ({ ...s, offer: null, result: { ok: true, message: 'Dropped. Nothing ran.' } })

export function step(s: Session, e: Event): Session {
  switch (e.type) {
    case 'sign': {
      const answer = readAnswer(e.sentence)
      if (s.offer && answer !== null) return answer ? finish(s) : drop(s)
      if (!wordsOf(e.sentence).length) return s
      const next: Session = { ...s, sentence: e.sentence.trim(), heard: e.heard ?? null, shown: 0, offer: null, result: null }
      return e.atOnce ? think({ ...next, shown: wordsOf(heardOf(next)).length }) : next
    }
    case 'word': {
      if (!reading(s)) return s
      const next = { ...s, shown: s.shown + 1 }
      return next.shown > wordsOf(heardOf(s)).length ? think({ ...next, shown: s.shown }) : next
    }
    case 'second':
      if (!s.offer || s.offer.left === null) return s
      return s.offer.left <= 1 ? finish(s) : { ...s, offer: { ...s.offer, left: s.offer.left - 1 } }
    case 'answer':
      return s.offer ? (e.yes ? finish(s) : drop(s)) : s
    case 'hold':
      return s.offer ? { ...s, offer: { ...s.offer, left: null } } : s
    case 'stop':
      return reading(s) ? { ...s, result: { ok: true, message: 'Stopped. Nothing ran.' } } : s
    case 'undo': {
      const { ok, message, desktop } = run(s.desktop, { type: 'undo' })
      return { ...s, desktop, offer: null, result: { ok, message } }
    }
    case 'close':
      return { ...s, desktop: { ...s.desktop, windows: s.desktop.windows.filter((w) => w.title !== e.window), before: null } }
    case 'alwaysAsk':
      return { ...s, alwaysAsk: e.on, offer: s.offer && e.on ? { ...s.offer, left: null } : s.offer }
    case 'reset':
      return { ...FRESH, alwaysAsk: s.alwaysAsk }
  }
}
