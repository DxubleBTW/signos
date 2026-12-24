import type { Action } from '@shared/actions'
import { describeAction } from '@engine/describe'
import { interpretWithRules } from '@engine/rules'
import { assess } from '@engine/safety'

/** Sentences to try. Which group each one lands in is decided by the app's rules, not by this list. */
const ALL = [
  'Open Notepad',
  'Open the calculator',
  'Open YouTube',
  'Search for the weather in Boston',
  'Write an email to Sam about lunch',
  'Open the file budget',
  'Switch to Chrome',
  'Turn the volume up',
  'Set the volume to 30 percent',
  'Mute the sound',
  'Show me the desktop',
  'Scroll down',
  'Go back',
  'Open a new tab',
  'Copy that',
  'Select all',
  'Undo that',
  'Close Notepad',
  'Type meet me at noon',
  'Paste',
  'Save',
  'Press Enter',
  "Don't close Notepad",
  'My sister is visiting next week'
]
export type Group = 'runs' | 'asks' | 'never'
export interface Line {
  sentence: string
  /** What the app would do, in the app's words. Empty when nothing runs. */
  does: string
  action: Action | null
}

export function lookUp(sentence: string): { group: Group; line: Line } {
  const read = interpretWithRules(sentence)
  if (read?.kind !== 'action') return { group: 'never', line: { sentence, does: '', action: null } }
  const { title } = describeAction(read.action, 'Notepad')
  const { needsYes } = assess(read.action, { by: 'rules', targetWindow: 'Notepad' })
  return { group: needsYes ? 'asks' : 'runs', line: { sentence, does: title, action: read.action } }
}
export const GROUPS: Record<Group, Line[]> = { runs: [], asks: [], never: [] }
for (const s of ALL) {
  const { group, line } = lookUp(s)
  GROUPS[group].push(line)
}
