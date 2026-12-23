import { interpretWithRules } from '@engine/rules'
import { assess } from '@engine/safety'

/** Sentences to try on the page. Which group each one lands in is decided by the app's rules, not by this list. */
const ALL = [
  'Open Notepad',
  'Type meet me at noon',
  'Close Notepad',
  "Don't close Notepad",
  'Search for the weather in Boston',
  'Open YouTube',
  'Turn the volume up',
  'Set the volume to 30',
  'Mute the sound',
  'Switch to Chrome',
  'Write an email to Sam about lunch',
  'Show me the desktop',
  'Undo that',
  'Paste',
  'Save',
  'Press Enter',
  'My sister is visiting next week'
]
export type Group = 'runs' | 'asks' | 'never'

export function groupOf(sentence: string): Group {
  const read = interpretWithRules(sentence)
  if (read?.kind !== 'action') return 'never'
  return assess(read.action, { by: 'rules', targetWindow: 'Notepad' }).needsYes ? 'asks' : 'runs'
}
export const GROUPS: Record<Group, string[]> = { runs: [], asks: [], never: [] }
for (const s of ALL) GROUPS[groupOf(s)].push(s)
