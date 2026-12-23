import type { Action, KeyCommand } from '@shared/actions'

const KEYS: Record<KeyCommand, string> = {
  copy: 'Copy',
  paste: 'Paste',
  select_all: 'Select everything',
  save: 'Save',
  enter: 'Press Enter',
  escape: 'Press Escape',
  scroll_up: 'Scroll up',
  scroll_down: 'Scroll down',
  go_back: 'Go back',
  new_tab: 'Open a new tab',
  show_desktop: 'Show the desktop'
}

const short = (s: string, max = 60): string => (s.length > max ? `${s.slice(0, max - 3).trimEnd()}...` : s)

function title(a: Action, targetWindow: string | null): string {
  switch (a.type) {
    case 'open_app':
      return `Open ${a.app}`
    case 'open_website':
      return `Open the website ${a.site}`
    case 'web_search':
      return `Search the web for "${short(a.query)}"`
    case 'type_text':
      return `Type "${short(a.text)}"`
    case 'switch_window':
      return `Switch to ${short(a.target)}`
    case 'close_window':
      return `Close ${short(a.target ?? targetWindow ?? 'this window')}`
    case 'volume':
      return { up: 'Turn the volume up', down: 'Turn the volume down', mute: 'Mute the sound', unmute: 'Turn the sound back on' }[a.change]
    case 'set_volume':
      return `Set the volume to ${a.level} percent`
    case 'open_file':
      return `Open the file ${short(a.name)}`
    case 'draft_email':
      return a.to ? `Start an email to ${short(a.to)}` : 'Start an email'
    case 'press_key':
      return KEYS[a.key]
    case 'undo':
      return 'Undo the last action'
  }
}

export interface Detail {
  label: string
  text: string
}

/** The complete text that will be typed, searched or put in an email. Empty when the title already shows all of it. */
export function detailsOf(action: Action): Detail[] {
  const parts: [string, string | undefined][] =
    action.type === 'type_text'
      ? [['Text', action.text]]
      : action.type === 'web_search'
        ? [['Search', action.query]]
        : action.type === 'draft_email'
          ? [['To', action.to], ['Subject', action.subject], ['Message', action.body]]
          : []
  const given = parts.flatMap(([label, text]) => (text ? [{ label, text }] : []))
  const shown = title(action, null)
  // A subject and a message are never in the title, whatever their words are.
  return given.length > 1 || given.some((d) => d.label === 'Subject' || d.label === 'Message' || !shown.includes(d.text)) ? given : []
}

export function describeAction(action: Action, targetWindow: string | null): { title: string; question: string } {
  const t = title(action, targetWindow)
  return { title: t, question: `${t}?` }
}
