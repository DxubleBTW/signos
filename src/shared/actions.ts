import { z } from 'zod'

/**
 * The complete list of things SignOS can do. Rules, shortcuts and Claude can only
 * produce a value that passes `ActionSchema`. There is no action that runs a command line.
 */

/** Checked before trimming, so a stray Enter is refused rather than quietly removed. */
const text = (max: number, refused: RegExp) =>
  z
    .string()
    .refine((s) => !refused.test(s), 'control characters are not allowed')
    .pipe(z.string().trim().min(1).max(max))

/** One line of plain text. It can never press Enter. */
const line = (max: number) => text(max, /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/)

/** Text of an email body. Line breaks are fine because it only fills in a draft. */
const paragraph = (max: number) => text(max, /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/)

/** The name of an app, as people say it. Paths, switches and program files are not names. */
const appName = line(80).refine((s) => !/[\\/|<>&^%]|\.(?:exe|com|bat|cmd|ps1|vbs|js|msi|lnk)\b/i.test(s), 'not an app name')

export const KEY_COMMANDS = [
  // Text
  'copy', 'cut', 'paste', 'select_all', 'delete', 'backspace', 'redo', 'save', 'print', 'find',
  // Keys
  'enter', 'escape', 'next_field', 'previous_field', 'up', 'down', 'left', 'right',
  // Pages and tabs
  'scroll_up', 'scroll_down', 'page_top', 'page_bottom', 'go_back', 'go_forward', 'refresh',
  'new_tab', 'close_tab', 'reopen_tab', 'next_tab', 'previous_tab', 'zoom_in', 'zoom_out', 'zoom_reset',
  // The window in use
  'full_screen', 'minimize', 'maximize', 'snap_left', 'snap_right',
  // Windows itself
  'show_desktop', 'all_windows', 'start_menu', 'screenshot', 'live_captions', 'play_pause', 'next_track', 'previous_track', 'lock'
] as const
export type KeyCommand = (typeof KEY_COMMANDS)[number]
/** These go to Windows itself, whatever window is in front. */
export const GLOBAL_KEYS: ReadonlySet<KeyCommand> = new Set<KeyCommand>([
  'show_desktop', 'all_windows', 'start_menu', 'screenshot', 'live_captions', 'play_pause', 'next_track', 'previous_track', 'lock'
])

/** Pages of the Windows settings. */
export const SETTINGS_PAGES = [
  'wifi', 'bluetooth', 'display', 'sound', 'battery', 'updates', 'notifications', 'accessibility', 'captions', 'camera', 'apps',
  'language', 'date', 'background', 'mouse', 'printers', 'storage'
] as const
export type SettingsPage = (typeof SETTINGS_PAGES)[number]

export const FOLDERS = ['desktop', 'documents', 'downloads', 'pictures', 'videos', 'music'] as const
export type Folder = (typeof FOLDERS)[number]

/** Sites that can be searched directly. */
export const SEARCH_PLACES = ['youtube', 'maps', 'directions', 'images', 'wikipedia', 'amazon', 'netflix'] as const
export type SearchPlace = (typeof SEARCH_PLACES)[number]

export const ActionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('open_app'), app: appName }),
  z.strictObject({ type: z.literal('open_website'), site: line(100) }),
  z.strictObject({ type: z.literal('web_search'), query: line(200), place: z.enum(SEARCH_PLACES).optional() }),
  z.strictObject({ type: z.literal('type_text'), text: line(500) }),
  z.strictObject({ type: z.literal('switch_window'), target: line(80) }),
  /** No target means the window in use when the user started signing. */
  z.strictObject({ type: z.literal('close_window'), target: line(80).optional() }),
  z.strictObject({ type: z.literal('volume'), change: z.enum(['up', 'down', 'mute', 'unmute']) }),
  z.strictObject({ type: z.literal('set_volume'), level: z.number().int().min(0).max(100) }),
  z.strictObject({ type: z.literal('open_file'), name: line(120) }),
  z.strictObject({
    type: z.literal('draft_email'),
    to: line(120).optional(),
    subject: line(150).optional(),
    body: paragraph(1000).optional()
  }),
  z.strictObject({ type: z.literal('press_key'), key: z.enum(KEY_COMMANDS) }),
  /** Presses a button, link, tab or box in the window in use, found by its name. */
  z.strictObject({ type: z.literal('click'), name: line(80) }),
  z.strictObject({ type: z.literal('open_settings'), page: z.enum(SETTINGS_PAGES) }),
  z.strictObject({ type: z.literal('open_folder'), folder: z.enum(FOLDERS) }),
  z.strictObject({ type: z.literal('undo') })
])

export type Action = z.infer<typeof ActionSchema>
export type ActionType = Action['type']

/** Who turned the sentence into an action. */
export type InterpretedBy =
  | 'rules'
  | 'shortcut'
  /** The hands moved like in a sentence that SignOS has an example of. */
  | 'moves'
  | 'claude'

export type Interpretation =
  /** `sentence` is there when the action comes from other words than the ones that were read. */
  | { kind: 'action'; action: Action; by: InterpretedBy; sentence?: string }
  /** The user answered a question with yes or no instead of giving a command. */
  | { kind: 'answer'; yes: boolean }
  | { kind: 'unclear'; reason: UnclearReason }

export type UnclearReason =
  | 'empty'
  | 'not_a_command'
  /** Rules did not match and Claude is off, offline or over its limit. */
  | 'helper_unavailable'
