import traces from './traces.json'

/** Synthetic test clips, made with an avatar. The files are copied by `npm run media` and are not in the repo. */
const FILES: Record<string, string> = {
  'close notepad': 'close-notepad',
  'open notepad': 'open-notepad',
  "don't close notepad": 'do-not-close',
  'type meet me at noon': 'type-noon',
  'search for the weather in boston': 'search-weather',
  'open youtube': 'open-youtube',
  'write an email to sam about lunch': 'email-sam',
  'switch to chrome': 'switch-chrome',
  'my sister is visiting next week': 'not-a-command',
  'undo that': 'undo',
  'show the desktop': 'show-desktop'
}
export interface Clip {
  id: string
  /** Seconds. */
  length: number
  /** The path of one fingertip, 20 points a second, from 0 to 1 across the picture. Found by the hand tracker. */
  trace: number[][]
}

export function clipFor(sentence: string): Clip | null {
  const id = FILES[sentence.toLowerCase().replace(/[.!]+$/, '')] as keyof typeof traces | undefined
  return id ? { id, ...traces[id] } : null
}
