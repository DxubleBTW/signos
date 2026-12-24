/** Realistic states for every overlay phase and every panel page, for the gallery. */
import type { AccessStatus, PanelPage, Signs } from '@shared/api'
import type { Settings, Shortcut } from '@shared/settings'
import type { ActionView, AppState, HistoryEntry, Transcript } from '@shared/state'

export interface Fixture {
  id: string
  title: string
  state: Partial<AppState>
  settings?: Partial<Settings>
  access?: AccessStatus
  taught?: Signs['taught']
}

export interface PanelFixture extends Fixture {
  page: PanelPage
}

const MIN = 60_000
const now = Date.now()

const said = (text: string, extra: Partial<Transcript> = {}): Transcript => ({
  text,
  final: true,
  edited: false,
  canSendFeedback: true,
  ...extra
})
const partial = (text: string): Transcript => ({ text, final: false, edited: false, canSendFeedback: false })

const openNotepad: ActionView = {
  id: 1,
  details: [],
  action: { type: 'open_app', app: 'Notepad' },
  title: 'Open Notepad',
  question: 'Open Notepad?',
  warnings: [],
  needsYes: false,
  by: 'rules'
}

const searchPizza: ActionView = {
  id: 2,
  details: [],
  action: { type: 'web_search', query: 'pizza near me' },
  title: 'Search the web for "pizza near me"',
  question: 'Search for "pizza near me"?',
  warnings: [],
  needsYes: false,
  by: 'rules'
}

const switchChrome: ActionView = {
  id: 9,
  details: [],
  action: { type: 'switch_window', target: 'Chrome' },
  title: 'Switch to Google Chrome',
  question: 'Switch to Google Chrome?',
  warnings: ['SignOS knew this by how your hands moved. Check that it is what you meant.'],
  needsYes: true,
  by: 'moves'
}

const closeNotepad: ActionView = {
  id: 3,
  details: [],
  action: { type: 'close_window', target: 'Notepad' },
  title: 'Close Notepad',
  question: 'Close Notepad?',
  warnings: ['Unsaved work may be lost.'],
  needsYes: true,
  by: 'rules'
}

const typeUnknown: ActionView = {
  id: 4,
  details: [],
  action: { type: 'type_text', text: 'see you at 5' },
  title: 'Type "see you at 5"',
  question: 'Type "see you at 5"?',
  warnings: ['SignOS cannot tell which window this goes to.', 'Check that the right window is in front.'],
  needsYes: true,
  by: 'rules'
}

const typeNotepad: ActionView = {
  id: 5,
  details: [{ label: 'Text', text: 'Hello, I will be 10 minutes late.' }],
  action: { type: 'type_text', text: 'Hello, I will be 10 minutes late.' },
  title: 'Type "Hello, I will be 10 minutes late."',
  question: 'Type "Hello, I will be 10 minutes late."?',
  warnings: ['If text is selected there, this replaces it.'],
  needsYes: true,
  by: 'rules'
}

const LONG = 'Hello, I will be 10 minutes late. Please start without me and save me a seat near the front, so I can see the interpreter. I have the slides on my laptop. If the projector does not work, ask Sam for the adapter in the second drawer. See you soon!'
const typeLong: ActionView = { ...typeNotepad, id: 8, details: [{ label: 'Text', text: LONG }], action: { type: 'type_text', text: LONG }, title: `Type "${LONG.slice(0, 40)}..."`, question: `Type "${LONG.slice(0, 40)}..."?` }

const claudeMusic: ActionView = {
  id: 6,
  details: [],
  action: { type: 'open_app', app: 'Spotify' },
  title: 'Open Spotify',
  question: 'Open Spotify?',
  warnings: [],
  needsYes: true,
  by: 'claude'
}

const pressEnter: ActionView = {
  id: 7,
  details: [],
  action: { type: 'press_key', key: 'enter' },
  title: 'Press Enter',
  question: 'Press Enter in Microsoft Teams?',
  warnings: ['It may send a message or submit a form.'],
  needsYes: true,
  by: 'shortcut'
}

export const HISTORY: HistoryEntry[] = [
  { id: 'h6', at: now - 2 * MIN, sentence: 'type hello I will be 10 minutes late', title: 'Type "Hello, I will be 10 minutes late."', outcome: 'done', canUndo: true },
  { id: 'h5', at: now - 5 * MIN, sentence: 'close chrome', title: 'Close Google Chrome', outcome: 'cancelled', canUndo: false },
  { id: 'h4', at: now - 9 * MIN, sentence: 'open photoshop', title: 'Open Photoshop', outcome: 'failed', message: 'I could not find an app called Photoshop.', canUndo: false },
  { id: 'h3', at: now - 14 * MIN, sentence: 'volume down', title: 'Turn the volume down', outcome: 'undone', canUndo: false },
  { id: 'h2', at: now - 20 * MIN, sentence: 'open notepad', title: 'Open Notepad', outcome: 'done', canUndo: false },
  { id: 'h1', at: now - 26 * 60 * MIN, sentence: 'search weather in boston', title: 'Search the web for "weather in boston"', outcome: 'done', canUndo: false }
]

export const SHORTCUTS: Shortcut[] = [
  { id: 's1', phrase: 'start work', action: { type: 'open_app', app: 'Microsoft Teams' } },
  { id: 's2', phrase: 'my email', action: { type: 'open_website', site: 'outlook.com' } },
  { id: 's3', phrase: 'running late', action: { type: 'type_text', text: 'Sorry, I am running about 10 minutes late.' } },
  { id: 's4', phrase: 'send it', action: { type: 'press_key', key: 'enter' } }
]

const live: Partial<AppState> = { listening: true, targetWindow: 'Untitled - Notepad', history: HISTORY }

export const OVERLAY_FIXTURES: Fixture[] = [
  { id: 'idle', title: 'idle', state: { phase: 'idle', history: HISTORY } },
  { id: 'idle-message', title: 'idle, after a result', state: { phase: 'idle', message: 'Opened Notepad.', canUndo: true } },
  { id: 'practice', title: 'idle, practice mode (no code)', state: { phase: 'idle', mode: 'practice' }, access: { hasCode: false, sessionsLeftToday: null } },
  { id: 'connecting', title: 'connecting', state: { ...live, phase: 'connecting' } },
  { id: 'waiting', title: 'waiting, place 3', state: { ...live, phase: 'waiting', queuePosition: 3 } },
  { id: 'waiting-unknown', title: 'waiting, place unknown', state: { ...live, phase: 'waiting', queuePosition: null } },
  { id: 'ready', title: 'ready', state: { ...live, phase: 'ready' } },
  { id: 'ready-message', title: 'ready, after a result', state: { ...live, phase: 'ready', message: 'Opened Notepad.', canUndo: true } },
  { id: 'ready-byhand', title: 'ready, hands-free off', state: { ...live, phase: 'ready' }, settings: { handsFree: false } },
  { id: 'upload', title: 'ready, upload mode', state: { ...live, phase: 'ready', mode: 'upload' } },
  { id: 'signing-empty', title: 'signing, no words yet', state: { ...live, phase: 'signing', transcript: partial('') } },
  { id: 'signing', title: 'signing', state: { ...live, phase: 'signing', transcript: partial('open note') } },
  { id: 'signing-byhand', title: 'signing, hands-free off', state: { ...live, phase: 'signing', transcript: partial('search for pizza') }, settings: { handsFree: false } },
  { id: 'synthetic', title: 'signing, synthetic clip', state: { ...live, phase: 'signing', source: 'clip', synthetic: true, transcript: partial('search for weather') } },
  { id: 'clip-file', title: 'ready, video file', state: { ...live, phase: 'ready', source: 'clip', synthetic: false } },
  { id: 'finishing', title: 'finishing', state: { ...live, phase: 'finishing', transcript: partial('open notepad') } },
  { id: 'thinking', title: 'thinking', state: { ...live, phase: 'thinking', transcript: said('open notepad') } },
  { id: 'review', title: 'review, countdown', state: { ...live, phase: 'review', transcript: said('open notepad'), action: openNotepad, autoRunAt: now + 5000 } },
  { id: 'review-wait', title: 'review, waits for Yes', state: { ...live, phase: 'review', transcript: said('search for pizza near me'), action: searchPizza, autoRunAt: null }, settings: { autoRunSeconds: 0 } },
  { id: 'review-answer', title: 'review, reading an answer', state: { ...live, phase: 'review', transcript: said('open notepad'), action: openNotepad, autoRunAt: null, message: 'Reading your answer' } },
  { id: 'review-edited', title: 'review, after an edit', state: { ...live, phase: 'review', transcript: said('open notepad', { edited: true }), action: openNotepad, autoRunAt: now + 5000 }, settings: { sendFeedback: true } },
  { id: 'confirm-typed', title: 'confirm, typed while not listening', state: { phase: 'confirm', listening: false, transcript: said('type Hello, I will be 10 minutes late.'), action: typeNotepad, targetWindow: 'Untitled - Notepad' } },
  { id: 'confirm-long', title: 'confirm, long text', state: { ...live, phase: 'confirm', transcript: said(`type ${LONG}`), action: typeLong, targetWindow: 'Untitled - Notepad' } },
  { id: 'idle-hotkey', title: 'idle, shortcut key taken', state: { phase: 'idle', hotkeyTaken: true } },
  { id: 'confirm', title: 'confirm, close window', state: { ...live, phase: 'confirm', transcript: said('close notepad'), action: closeNotepad } },
  { id: 'confirm-type', title: 'confirm, unknown window', state: { ...live, phase: 'confirm', transcript: said('type see you at 5'), action: typeUnknown, targetWindow: null } },
  { id: 'confirm-claude', title: 'confirm, Claude guess', state: { ...live, phase: 'confirm', transcript: said('put on some music'), action: claudeMusic } },
  { id: 'confirm-moves', title: 'confirm, known by movement', state: { ...live, phase: 'confirm', transcript: said('Switch to Chrome.', { heard: 'Sophomore.', canSendFeedback: false }), action: switchChrome } },
  { id: 'confirm-shortcut', title: 'confirm, shortcut, avatar signing', state: { ...live, phase: 'confirm', transcript: said('send it'), action: pressEnter, targetWindow: 'Chat | Microsoft Teams', avatarSigning: true } },
  { id: 'running', title: 'running', state: { ...live, phase: 'running', transcript: said('type hello I will be 10 minutes late'), action: typeNotepad } },
  { id: 'done', title: 'done', state: { ...live, phase: 'done', transcript: said('type hello I will be 10 minutes late'), action: typeNotepad, message: 'Typed the text into Untitled - Notepad.', canUndo: true } },
  { id: 'unclear', title: 'unclear, with a reason', state: { ...live, phase: 'unclear', transcript: said('open photoshop'), message: 'I could not find an app called Photoshop.' } },
  { id: 'unclear-alike', title: 'unclear, but signed like some commands', state: { ...live, phase: 'unclear', transcript: said('open the door'), message: 'This does not look like something SignOS can do, so nothing ran.', alike: ['Open Netflix.', 'Open YouTube.'] } },
  { id: 'unclear-plain', title: 'unclear, not a command', state: { ...live, phase: 'unclear', transcript: said('my sister is coming over later') } },
  { id: 'failed-retry', title: 'failed, retry', state: { phase: 'failed', listening: false, message: 'The connection to Sign-Speak dropped. Nothing ran.', fix: 'retry' } },
  { id: 'failed-settings', title: 'failed, open settings', state: { phase: 'failed', listening: false, message: 'Sign-Speak did not accept the access code. Check the code in settings.', fix: 'open_settings' } },
  { id: 'failed-camera', title: 'failed, camera', state: { phase: 'failed', listening: false, message: 'Windows did not let SignOS use the camera.', fix: 'camera_permission' } },
  { id: 'failed-action', title: 'failed, action', state: { ...live, phase: 'failed', transcript: said('switch to excel'), message: 'Excel is not open, so SignOS could not switch to it.', fix: null } }
]

const panelBase: Partial<AppState> = { history: HISTORY }

export const PANEL_FIXTURES: PanelFixture[] = [
  { id: 'settings', page: 'settings', title: 'settings', state: panelBase, settings: { shortcuts: SHORTCUTS } },
  { id: 'settings-hotkey', page: 'settings', title: 'settings, shortcut key taken', state: { ...panelBase, hotkeyTaken: true } },
  { id: 'settings-nocode', page: 'settings', title: 'settings, no access code', state: panelBase, access: { hasCode: false, sessionsLeftToday: null } },
  { id: 'signs', page: 'signs', title: 'teach', state: panelBase, taught: [{ sentence: 'Open Notepad', times: 2 }, { sentence: 'start work', times: 1 }] },
  { id: 'signs-empty', page: 'signs', title: 'teach, nothing yet', state: panelBase },
  { id: 'shortcuts', page: 'shortcuts', title: 'shortcuts', state: panelBase, settings: { shortcuts: SHORTCUTS } },
  { id: 'shortcuts-empty', page: 'shortcuts', title: 'shortcuts, empty', state: panelBase },
  { id: 'history', page: 'history', title: 'history', state: panelBase },
  { id: 'history-empty', page: 'history', title: 'history, empty', state: { history: [] } },
  { id: 'onboarding', page: 'onboarding', title: 'onboarding', state: { phase: 'idle' }, access: { hasCode: false, sessionsLeftToday: null } }
]
