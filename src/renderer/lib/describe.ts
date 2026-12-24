import type { Action, ActionType, Folder, KeyCommand, SearchPlace, SettingsPage } from '@shared/actions'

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
  click: 'Press a button or link',
  open_settings: 'Open a settings page',
  open_folder: 'Open a folder',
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
  show_desktop: 'Show the desktop',
  cut: 'Cut (Ctrl + X)',
  delete: 'Delete',
  backspace: 'Backspace',
  redo: 'Redo (Ctrl + Y)',
  print: 'Print (Ctrl + P)',
  find: 'Find on the page (Ctrl + F)',
  next_field: 'Next field (Tab)',
  previous_field: 'Previous field (Shift + Tab)',
  up: 'Up arrow',
  down: 'Down arrow',
  left: 'Left arrow',
  right: 'Right arrow',
  page_top: 'Top of the page',
  page_bottom: 'Bottom of the page',
  go_forward: 'Go forward',
  refresh: 'Refresh (F5)',
  close_tab: 'Close the tab',
  reopen_tab: 'Reopen the closed tab',
  next_tab: 'Next tab',
  previous_tab: 'Previous tab',
  zoom_in: 'Zoom in',
  zoom_out: 'Zoom out',
  zoom_reset: 'Normal size',
  full_screen: 'Full screen (F11)',
  minimize: 'Minimize the window',
  maximize: 'Maximize the window',
  snap_left: 'Window to the left half',
  snap_right: 'Window to the right half',
  all_windows: 'Show all windows',
  start_menu: 'Start menu',
  screenshot: 'Take a screenshot',
  live_captions: 'Live captions on or off',
  play_pause: 'Play or pause',
  next_track: 'Next song or video',
  previous_track: 'Previous song or video',
  lock: 'Lock the PC'
}

export const PLACE_LABELS: Record<SearchPlace, string> = {
  youtube: 'YouTube',
  maps: 'Google Maps',
  directions: 'Directions in Google Maps',
  images: 'Google Images',
  wikipedia: 'Wikipedia',
  amazon: 'Amazon',
  netflix: 'Netflix'
}

export const PAGE_LABELS: Record<SettingsPage, string> = {
  wifi: 'Wi-Fi',
  bluetooth: 'Bluetooth',
  display: 'Display',
  sound: 'Sound',
  battery: 'Battery',
  updates: 'Windows Update',
  notifications: 'Notifications',
  accessibility: 'Accessibility',
  captions: 'Captions',
  camera: 'Camera',
  apps: 'Apps',
  language: 'Language',
  date: 'Date and time',
  background: 'Background',
  mouse: 'Mouse and touchpad',
  printers: 'Printers',
  storage: 'Storage'
}

export const FOLDER_LABELS: Record<Folder, string> = {
  desktop: 'Desktop',
  documents: 'Documents',
  downloads: 'Downloads',
  pictures: 'Pictures',
  videos: 'Videos',
  music: 'Music'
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
      if (action.place === 'directions') return `Get directions to ${action.query}`
      return `Search ${action.place ? PLACE_LABELS[action.place] : 'the web'} for "${action.query}"`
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
    case 'click':
      return `Press the button or link "${action.name}"`
    case 'open_settings':
      return `Open the settings page ${PAGE_LABELS[action.page]}`
    case 'open_folder':
      return `Open the folder ${FOLDER_LABELS[action.folder]}`
    case 'undo':
      return 'Undo the last action'
  }
}
