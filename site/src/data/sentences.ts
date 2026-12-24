import type { Action } from '@shared/actions'
import { describeAction } from '@engine/describe'
import { interpretWithRules } from '@engine/rules'
import { assess } from '@engine/safety'

/** Sentences to try, by what they are for. Which of them wait for Yes is decided by the app's rules, not by this list. */
const TRY = {
  'Apps and windows': ['Open Notepad', 'Switch to Chrome', 'Show me the desktop', 'Move this to the left', 'Close Notepad'],
  'Any button on screen': ['Click Reply', 'Click the Subscribe button', 'Next field', 'Press Enter'],
  Web: ['Open YouTube', 'Search for the weather in Boston', 'Play cooking videos on YouTube', 'Directions to the airport'],
  Pages: ['Scroll down', 'Go back', 'Open a new tab', 'Zoom in'],
  Writing: ['Type meet me at noon', 'Copy that', 'Select all', 'Paste', 'Undo that', 'Save'],
  'Files and email': ['Open the file budget', 'Open my downloads', 'Write an email to Sam about lunch'],
  'Sound and video': ['Turn the volume up', 'Set the volume to 30 percent', 'Mute the sound', 'Pause the video', 'Next song'],
  Windows: ['Open the calculator', 'Open Bluetooth settings', 'Turn on live captions', 'Take a screenshot', 'Lock the computer']
}
const NOTHING = ["Don't close Notepad", 'My sister is visiting next week']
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
export const TOPICS = Object.entries(TRY).map(([title, sentences]) => ({
  title,
  lines: sentences.map((s) => {
    const { group, line } = lookUp(s)
    GROUPS[group].push(line)
    return { sentence: s, asks: group === 'asks' }
  })
}))
for (const s of NOTHING) GROUPS[lookUp(s).group].push(lookUp(s).line)
