import type { Action, Folder, KeyCommand, SearchPlace, SettingsPage } from '@shared/actions'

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
  show_desktop: 'Show the desktop',
  cut: 'Cut',
  delete: 'Delete what is selected',
  backspace: 'Press Backspace',
  redo: 'Redo',
  print: 'Print',
  find: 'Find on this page',
  next_field: 'Press Tab',
  previous_field: 'Press Shift+Tab',
  up: 'Press the up arrow',
  down: 'Press the down arrow',
  left: 'Press the left arrow',
  right: 'Press the right arrow',
  page_top: 'Go to the top',
  page_bottom: 'Go to the bottom',
  go_forward: 'Go forward',
  refresh: 'Refresh the page',
  close_tab: 'Close this tab',
  reopen_tab: 'Bring back the closed tab',
  next_tab: 'Go to the next tab',
  previous_tab: 'Go to the previous tab',
  zoom_in: 'Zoom in',
  zoom_out: 'Zoom out',
  zoom_reset: 'Go back to normal size',
  full_screen: 'Switch full screen',
  minimize: 'Minimize this window',
  maximize: 'Maximize this window',
  snap_left: 'Move this window to the left half',
  snap_right: 'Move this window to the right half',
  all_windows: 'Show all windows',
  start_menu: 'Open the Start menu',
  screenshot: 'Take a screenshot',
  live_captions: 'Switch live captions',
  play_pause: 'Play or pause',
  next_track: 'Play the next one',
  previous_track: 'Play the previous one',
  lock: 'Lock this PC'
}
const PLACES: Record<SearchPlace, string> = { youtube: 'YouTube', maps: 'Google Maps', directions: 'Google Maps', images: 'Google Images', wikipedia: 'Wikipedia', amazon: 'Amazon', netflix: 'Netflix' }
export const PAGES: Record<SettingsPage, string> = {
  wifi: 'Wi-Fi', bluetooth: 'Bluetooth', display: 'display', sound: 'sound', battery: 'battery', updates: 'Windows Update', notifications: 'notification',
  accessibility: 'accessibility', captions: 'caption', camera: 'camera', apps: 'app', language: 'language', date: 'date and time', background: 'background',
  mouse: 'mouse', printers: 'printer', storage: 'storage'
}
export const FOLDER_NAMES: Record<Folder, string> = { desktop: 'Desktop', documents: 'Documents', downloads: 'Downloads', pictures: 'Pictures', videos: 'Videos', music: 'Music' }

const short = (s: string, max = 60): string => (s.length > max ? `${s.slice(0, max - 3).trimEnd()}...` : s)

function title(a: Action, targetWindow: string | null): string {
  switch (a.type) {
    case 'open_app':
      return `Open ${a.app}`
    case 'open_website':
      return `Open the website ${a.site}`
    case 'web_search':
      if (a.place === 'directions') return `Get directions to ${short(a.query)}`
      return `Search ${a.place ? PLACES[a.place] : 'the web'} for "${short(a.query)}"`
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
    case 'click':
      return `Press "${short(a.name)}"`
    case 'open_settings':
      return `Open the ${PAGES[a.page]} settings`
    case 'open_folder':
      return `Open the ${FOLDER_NAMES[a.folder]} folder`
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
