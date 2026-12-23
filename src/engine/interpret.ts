import { ActionSchema, type Action, type Interpretation } from '@shared/actions'
import type { Shortcut } from '@shared/settings'
import { readAnswer } from './answers'
import { interpretWithRules } from './rules'
import { matchShortcut } from './shortcuts'
import { MAX_SENTENCE } from './text'

export interface InterpretDeps {
  shortcuts: Shortcut[]
  /** True while a Yes or No question is on screen. */
  questionOpen: boolean
  /** Null when the user turned Claude off or there is no access code. */
  askClaude: ((sentence: string) => Promise<Action | null>) | null
}

export async function interpret(sentence: string, deps: InterpretDeps): Promise<Interpretation> {
  const answer = readAnswer(sentence)
  if (answer !== null && deps.questionOpen) return { kind: 'answer', yes: answer }

  const shortcut = matchShortcut(sentence, deps.shortcuts)
  if (shortcut) return { kind: 'action', action: shortcut, by: 'shortcut' }

  if (answer !== null) return { kind: 'unclear', reason: 'not_a_command' }

  const ruled = interpretWithRules(sentence)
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
