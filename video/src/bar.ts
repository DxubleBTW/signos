import type { ActionView, AppState } from '@shared/state'
import type { BarProps } from './app/Bar'
import { clamp } from './ease'
import type { Times } from './time'
import moves from './data/moves.json'

/** What the bar shows, second by second. The texts are the ones the app shows for these sentences. */

type Shown = Partial<AppState>
interface Step {
  at: number
  state: Shown
  /** When each word comes in, for a sentence that is being read. */
  words?: number[]
}

const view = (id: number, title: string, question: string, action: ActionView['action'], extra: Partial<ActionView> = {}): ActionView => ({ id, title, question, action, warnings: [], details: [], needsYes: false, by: 'rules', ...extra })
const close = view(1, 'Close Notepad', 'Close Notepad?', { type: 'close_window', target: 'Notepad' }, { warnings: ['Unsaved work may be lost.'], needsYes: true })
const open = view(2, 'Open Notepad', 'Open Notepad?', { type: 'open_app', app: 'Notepad' })
const desktop = view(3, 'Show the desktop', 'Show the desktop?', { type: 'press_key', key: 'show_desktop' }, { warnings: ['SignOS knew this by how your hands moved. Check that it is what you meant.'], needsYes: true, by: 'moves' })

const said = (text: string, extra = {}) => ({ text, final: true, edited: false, canSendFeedback: false, ...extra })
const READY: Shown = { phase: 'ready' }
const WINDOW = { targetWindow: 'Shopping list - Notepad' }
const reading = (text: string): Shown => ({ phase: 'signing', signing: true, transcript: { ...said(text), final: false } })

/** The moments that the bar, the windows and the 3D scene share. */
export function moments(t: Times) {
  const m = {
    signs: t.at(3, 'Just sign'),
    close: [t.at(3, 'turns it'), t.at(3, 'while')] as const,
    asks: t.at(4, 'into'),
    thumb: t.at(4, 'Hold'),
    closes: t.at(4, 'it closes'),
    open: t.parts[5]!.start + 0.1,
    opens: 0,
    closeAgain: t.at(5, 'Anything') - 0.1,
    dont: t.at(5, 'And if') - 0.05,
    follows: t.at(6, 'SignOS also') - 0.2,
    knew: t.at(6, 'It knows'),
    yes: t.at(6, 'desktop”'),
    shows: t.at(6, 'down go')
  }
  m.opens = Math.min(m.open + 5.05, m.closeAgain - 0.35)
  return m
}

export function barAt(t: Times, now: number): BarProps {
  const m = moments(t)
  const steps: Step[] = [
    { at: 0, state: READY },
    { at: m.signs + 0.4, state: reading('') },
    { at: m.close[0], state: reading('Close'), words: [m.close[0]] },
    { at: m.close[1], state: reading('Close Notepad.'), words: [...m.close] },
    { at: m.asks, state: { phase: 'confirm', transcript: said('Close Notepad.'), action: close } },
    { at: m.closes, state: { phase: 'done', transcript: said('Close Notepad.'), message: 'Closed Shopping list - Notepad.' } },
    { at: m.open, state: { phase: 'review', transcript: said('Open Notepad.'), action: open, autoRunAt: 5000 } },
    { at: m.opens, state: { phase: 'done', transcript: said('Open Notepad.'), message: 'Opened Notepad.' } },
    { at: m.closeAgain, state: { phase: 'confirm', transcript: said('Close Notepad.'), action: { ...close, id: 4 } } },
    { at: m.dont, state: { phase: 'unclear', transcript: said('Don’t close Notepad.'), message: 'This does not look like something SignOS can do, so nothing ran.' } },
    { at: t.parts[6]!.start - 0.1, state: READY },
    { at: m.follows, state: reading('') },
    { at: m.knew, state: { ...WINDOW, phase: 'confirm', transcript: said('Show the desktop.', { heard: '' }), action: desktop } },
    { at: m.shows, state: { phase: 'done', transcript: said('Show the desktop.'), message: 'Showing the desktop.' } }
  ]
  let i = steps.length - 1
  while (i && steps[i]!.at > now) i--
  const { at, state, words } = steps[i]!
  // Only a change of shape is a change. More words in the same bar are not.
  const start = steps.findLastIndex((s, n) => n <= i && s.state.phase !== steps[n - 1]?.state.phase)
  const since = now - steps[start]!.at
  const thumb = (from: number, to: number) => (now >= from && now < to ? clamp((now - from) / (to - from - 0.08), 0.001) : 0)
  const seconds = 5 * clamp((now - m.open) / (m.opens - m.open))
  const path = i >= 11 ? moves.desktopLive : moves.closeNotepad
  const drawn = i >= 11 ? (now - m.follows) / 2.4 : (now - m.signs) / 3
  return {
    state,
    before: start ? steps[start - 1]!.state : undefined,
    since,
    words: words?.map((w) => now - w),
    now: at === m.open ? seconds * 1000 : 0,
    fill: at === m.open ? seconds / 5 : 0,
    held: thumb(m.thumb, m.closes) || thumb(m.yes, m.shows),
    path: path.slice(0, Math.max(0, Math.floor(clamp(drawn) * path.length)))
  }
}
