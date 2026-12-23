import type { Action, ActionType, KeyCommand } from '@shared/actions'

/** Plain names for each kind of action, used in the shortcut editor. */
export const ACTION_LABELS: Record<ActionType, string> = {
  open_app: 'Open an app',
  open_website: 'Open a website',
  web_search: 'Search the web',
  type_text: 'Type some text',
  switch_window: 'Switch to a window',
  close_window: 'Close a window',
  volume: 'Change the volume',
  set_volume: 'Set the volume to a level',
  open_file: 'Open a file',
  draft_email: 'Start an email draft',
  press_key: 'Press a key',
  undo: 'Undo the last action'
}

export const KEY_LABELS: Record<KeyCommand, string> = {
  copy: 'Copy (Ctrl + C)',
  paste: 'Paste (Ctrl + V)',
  select_all: 'Select all (Ctrl + A)',
  save: 'Save (Ctrl + S)',
  enter: 'Enter',
  escape: 'Escape',
  scroll_up: 'Scroll up',
  scroll_down: 'Scroll down',
  go_back: 'Go back',
  new_tab: 'New tab',
  show_desktop: 'Show the desktop'
}

export const VOLUME_LABELS = {
  up: 'Turn it up',
  down: 'Turn it down',
  mute: 'Mute',
  unmute: 'Unmute'
} as const

/** A short sentence for a shortcut list. The engine writes the titles shown in the overlay. */
export function describeAction(action: Action): string {
  switch (action.type) {
    case 'open_app':
      return `Open ${action.app}`
    case 'open_website':
      return `Open the website ${action.site}`
    case 'web_search':
      return `Search the web for "${action.query}"`
    case 'type_text':
      return `Type "${action.text}"`
    case 'switch_window':
      return `Switch to ${action.target}`
    case 'close_window':
      return action.target ? `Close ${action.target}` : 'Close the window in use'
    case 'volume':
      return {
        up: 'Turn the volume up',
        down: 'Turn the volume down',
        mute: 'Mute the sound',
        unmute: 'Turn the sound back on'
      }[action.change]
    case 'set_volume':
      return `Set the volume to ${action.level}`
    case 'open_file':
      return `Open the file ${action.name}`
    case 'draft_email': {
      const to = action.to ? ` to ${action.to}` : ''
      const subject = action.subject ? ` about "${action.subject}"` : ''
      return `Start an email draft${to}${subject}`
    }
    case 'press_key':
      return `Press ${KEY_LABELS[action.key]}`
    case 'undo':
      return 'Undo the last action'
  }
}
