import { ActionSchema, type Action, type Interpretation } from '@shared/actions'
import type { Shortcut } from '@shared/settings'
import { readAnswer } from './answers'
import { interpretWithRules } from './rules'
import { matchShortcut } from './shortcuts'
import { MAX_SENTENCE, tidy } from './text'

export interface InterpretDeps {
  shortcuts: Shortcut[]
  /** True while a Yes or No question is on screen. */
  questionOpen: boolean
  /** A sentence that was signed like this one before. */
  signedLike?: string | null
  /** Null when the user turned Claude off or there is no access code. */
  askClaude: ((sentence: string) => Promise<Action | null>) | null
}

/** Words that say "do not" are never turned into doing it. */
export const saysNot = (sentence: string): boolean => /\b(?:not|never)\b|n't\b/i.test(tidy(sentence))

export async function interpret(sentence: string, deps: InterpretDeps): Promise<Interpretation> {
  const answer = readAnswer(sentence)
  if (answer !== null && deps.questionOpen) return { kind: 'answer', yes: answer }

  const shortcut = matchShortcut(sentence, deps.shortcuts)
  if (shortcut) return { kind: 'action', action: shortcut, by: 'shortcut' }

  const ruled = answer === null ? interpretWithRules(sentence) : null
  if (ruled && !(ruled.kind === 'unclear' && ruled.reason === 'empty')) return ruled

  if (deps.signedLike && !saysNot(sentence)) {
    const known = await interpret(deps.signedLike, { ...deps, signedLike: null, questionOpen: false })
    if (known.kind === 'action') return { ...known, by: 'moves', sentence: deps.signedLike }
  }
  if (answer !== null) return { kind: 'unclear', reason: 'not_a_command' }

  if (ruled) return ruled
  if (!deps.askClaude || sentence.length > MAX_SENTENCE) return { kind: 'unclear', reason: 'helper_unavailable' }
  try {
    const parsed = ActionSchema.safeParse(await deps.askClaude(sentence))
    return parsed.success
      ? { kind: 'action', action: parsed.data, by: 'claude' }
      : { kind: 'unclear', reason: 'not_a_command' }
  } catch {
    return { kind: 'unclear', reason: 'helper_unavailable' }
  }
}
