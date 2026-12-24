import { ActionSchema, type Action, type Folder, type Interpretation, type KeyCommand, type SearchPlace, type SettingsPage } from '@shared/actions'
import { fileEnding, isSafeToOpen } from './files'
import { isKnownSite, siteUrl } from './sites'
import { dropEndMarks, MAX_SENTENCE, plain, tidy } from './text'

const POLITE_START =
  /^(?:please|hey|hi|hello|ok|okay|now|signos|(?:can|could|would|will) you|can i|i want(?: you)? to|i need(?: you)? to|i would like(?: you)? to|i'd like(?: you)? to|let's|help me(?: to)?)\b,? /i
const POLITE_END = /,? (?:please|now|for me|thanks|thank you)$/i
const NEGATION =
  /\b(?:no|not|never|don't|dont|doesn't|didn't|won't|can't|cannot|shouldn't|wouldn't|isn't|aren't|stop|avoid|without|instead)\b/i
/** Words that mean the rest is a second command or a longer thought, not a name. */
const JOINED = /[,;"]|[.!?] |\b(?:and|then|but|or|because|when|if|after|before|while|that|who|yesterday|tomorrow)\b/i

/** Things people say with "the" that are apps. "Open the door" must not become an app name. */
const THE_APPS = new Set([
  'browser', 'calculator', 'calendar', 'camera', 'settings', 'clock', 'photos', 'notepad', 'paint', 'file explorer', 'control panel',
  'task manager', 'microsoft store', 'mail', 'maps', 'snipping tool'
])

const NUMBER_WORDS = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'
]
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']

function readNumber(text: string): number | null {
  const t = plain(text).replace(/ (?:percent|per cent)$/, '')
  if (/^\d{1,3}$/.test(t)) return Number(t)
  if (t === 'one hundred' || t === 'a hundred' || t === 'hundred' || t === 'full' || t === 'maximum' || t === 'max') return 100
  if (t === 'half') return 50
  const small = NUMBER_WORDS.indexOf(t)
  if (small >= 0) return small
  const [ten, unit, more] = t.split(' ')
  const tens = TENS.indexOf(ten ?? '')
  if (tens < 0 || more !== undefined) return null
  if (unit === undefined) return (tens + 2) * 10
  const ones = NUMBER_WORDS.indexOf(unit)
  return ones >= 1 && ones <= 9 ? (tens + 2) * 10 + ones : null
}

function stripPolite(sentence: string): string {
  let s = sentence
  for (let i = 0; i < 6; i++) {
    const next = s.replace(POLITE_START, '')
    if (next === s) break
    s = next
  }
  return s
}

/** A name of an app, window, file or person. Null when it looks like more than a name. */
function name(raw: string | undefined): string | null {
  const s = dropEndMarks(raw ?? '').replace(/^"|"$/g, '')
  return s && !JOINED.test(s) && s.split(' ').length <= 6 ? s : null
}

function readEmail(s: string): Action | null {
  const m =
    /^(?:write|send|draft|compose|start|create|make) (?:an? |the )?(?:new )?(?:e-?mail|mail)(?<rest>,? .+)?$/i.exec(s) ??
    /^e-?mail(?<rest> .+)$/i.exec(s)
  if (!m) return null
  let rest = dropEndMarks(m.groups?.rest ?? '') === '' ? '' : (m.groups?.rest ?? '')
  const draft: Extract<Action, { type: 'draft_email' }> = { type: 'draft_email' }

  const body = /^(.*?)(?:,? and)? (?:saying|that says|say) (.+)$/i.exec(rest)
  if (body) {
    rest = body[1]!
    draft.body = body[2]!.replace(/^"|"$/g, '')
  }
  const subject = /^(.*?) about (.+)$/i.exec(rest)
  if (subject) {
    rest = subject[1]!
    draft.subject = dropEndMarks(subject[2]!)
  }
  // "Write an email, will you?" names nobody.
  if (/\b(?:will|would|can|could|won't) you$/i.test(dropEndMarks(rest))) return null
  rest = rest.replace(/^,? (?:to )?/i, '').trim()
  if (rest) {
    const to = name(rest)
    if (!to || to.split(' ').length > 4 || /\b(?:draft|e-?mail|send|write)\b/i.test(to)) return null
    draft.to = to
  }
  return draft
}

const PLACE_WORDS: Record<string, SearchPlace> = { youtube: 'youtube', 'google maps': 'maps', maps: 'maps', 'the map': 'maps', images: 'images', 'google images': 'images', wikipedia: 'wikipedia', amazon: 'amazon', netflix: 'netflix' }
const PLACE = 'youtube|(?:google )?maps|the map|(?:google )?images|wikipedia|amazon|netflix'
const IN_PLACE = new RegExp(`^(?:search|look on|look in) (${PLACE}) for (.+)$`, 'i')
const ON_PLACE = new RegExp(`^(?:search for|search|look up|look for|find|play|watch) (.+) (?:on|in) (${PLACE})$`, 'i')

/** A search inside one site, or the way to a place. */
function readPlaceSearch(s: string): Action | null {
  const whole = dropEndMarks(s)
  const way = /^(?:(?:get|give|show|find)(?: me)? )?(?:the )?directions to (.+)$/i.exec(whole)
  if (way) return { type: 'web_search', query: way[1]!, place: 'directions' }
  const first = IN_PLACE.exec(whole)
  if (first) return { type: 'web_search', query: first[2]!, place: PLACE_WORDS[first[1]!.toLowerCase()]! }
  const last = ON_PLACE.exec(whole)
  if (last) return { type: 'web_search', query: last[1]!, place: PLACE_WORDS[last[2]!.toLowerCase()]! }
  return null
}

/** Commands that carry the user's own words. These may contain "and" or "not". */
function readFreeText(s: string): Action | null {
  const email = readEmail(s)
  if (email) return email

  const inside = readPlaceSearch(s)
  if (inside) return inside

  const search =
    /^(?:search (?:the )?(?:web|internet|online|google)(?: for)?|search for|search|look up|look for(?! (?:me|us|him|them|my|your|his|her|our|their)\b)(?!.*\b(?:files?|folders?|windows?|documents?)\b)|google) (.+)$/i.exec(s)
  if (search) return { type: 'web_search', query: dropEndMarks(search[1]!) }

  return null
}

/** Reads from the untouched sentence, so spacing and quotes are typed exactly as given. */
function readTyping(raw: string): Action | null {
  if (/^write (?:an? |the )?(?:new )?(?:e-?mail|mail)\b/i.test(raw)) return null
  const type = /^(?:type|write)(?: the words?)?:? (.+)$/i.exec(raw)
  return type ? { type: 'type_text', text: type[1]!.replace(/^["\u201c](.*)["\u201d]$/, '$1') } : null
}

const THIS = '(?: (?:this|that|it))?'
const WINDOW = '(?: (?:this|that|it|the window|this window|the current window))?'
const PAGE = '(?: (?:this|that|it|the page|this page))?'
/** Whole sentences only, in lower case and without punctuation. */
const KEY_WORDS: [RegExp, KeyCommand][] = (
  [
    [`cut${THIS}`, 'cut'],
    [`delete${THIS}|(?:press|hit) (?:the )?delete(?: key)?`, 'delete'],
    ['backspace|(?:press|hit) (?:the )?backspace(?: key)?', 'backspace'],
    [`redo${THIS}`, 'redo'],
    ['print(?: (?:this|that|it|(?:the|this) (?:page|document|file)))?', 'print'],
    ['find (?:on|in) (?:the|this) (?:page|document)', 'find'],
    ['(?:press|hit) (?:the )?tab(?: key)?|(?:go to (?:the )?)?next (?:field|box)', 'next_field'],
    ['(?:go to (?:the )?)?previous (?:field|box)', 'previous_field'],
    ['(?:press|hit) (?:the )?up(?: arrow)?(?: key)?', 'up'],
    ['(?:press|hit) (?:the )?down(?: arrow)?(?: key)?', 'down'],
    ['(?:press|hit) (?:the )?left(?: arrow)?(?: key)?', 'left'],
    ['(?:press|hit) (?:the )?right(?: arrow)?(?: key)?', 'right'],
    ['(?:go|scroll) (?:back )?to (?:the )?top(?: of (?:the|this) page)?', 'page_top'],
    ['(?:go|scroll) (?:down )?to (?:the )?(?:bottom|end)(?: of (?:the|this) page)?', 'page_bottom'],
    ['go forward', 'go_forward'],
    [`(?:refresh|reload)${PAGE}`, 'refresh'],
    ['close (?:this|the|that|the current) tab', 'close_tab'],
    ['(?:reopen|open|bring back) (?:the |that |my )?(?:closed|last) tab(?: again)?|reopen (?:the|that) tab', 'reopen_tab'],
    ['(?:(?:go|switch) to (?:the )?)?next tab', 'next_tab'],
    ['(?:(?:go|switch) (?:back )?to (?:the )?)?(?:previous|last) tab', 'previous_tab'],
    [`zoom in|make (?:it|the text|the page|this|everything) (?:bigger|larger)`, 'zoom_in'],
    [`zoom out|make (?:it|the text|the page|this|everything) smaller`, 'zoom_out'],
    ['(?:reset|normal) (?:the )?zoom', 'zoom_reset'],
    ['(?:(?:go|switch|change) (?:to )?|make (?:it|this) |exit |leave )?(?:the )?full ?screen', 'full_screen'],
    [`minimize${WINDOW}`, 'minimize'],
    [`maximize${WINDOW}`, 'maximize'],
    ['(?:move|put|snap) (?:this|it|the window|this window) (?:to|on) the left(?: side| half)?', 'snap_left'],
    ['(?:move|put|snap) (?:this|it|the window|this window) (?:to|on) the right(?: side| half)?', 'snap_right'],
    ['show(?: me)? (?:all|all my|all the|my|all of my) (?:open )?windows', 'all_windows'],
    ['open (?:the )?start(?: menu)?', 'start_menu'],
    ['(?:take (?:a |the )?)?screenshot', 'screenshot'],
    ['(?:turn|switch) (?:on|off) (?:the )?(?:live )?captions|(?:turn|switch) (?:the )?(?:live )?captions (?:on|off)|(?:show|start) (?:the )?live captions', 'live_captions'],
    ['(?:play|pause|resume)(?: (?:it|this|that|(?:the |my )?(?:music|song|video|movie)))?', 'play_pause'],
    ['(?:(?:play|go to) (?:the )?)?next (?:song|track|video)|skip (?:this|the) song', 'next_track'],
    ['(?:(?:play|go to) (?:the )?)?(?:previous|last) (?:song|track|video)', 'previous_track'],
    ['lock (?:(?:the|my|this) )?(?:computer|pc|screen|laptop)', 'lock']
  ] as [string, KeyCommand][]
).map(([words, key]) => [new RegExp(`^(?:${words})$`), key])

const PAGE_WORDS: Record<string, SettingsPage> = {
  wifi: 'wifi', 'wi fi': 'wifi', internet: 'wifi', network: 'wifi', bluetooth: 'bluetooth', display: 'display', screen: 'display', brightness: 'display', sound: 'sound',
  volume: 'sound', battery: 'battery', power: 'battery', update: 'updates', updates: 'updates', 'windows update': 'updates', notification: 'notifications',
  notifications: 'notifications', accessibility: 'accessibility', caption: 'captions', captions: 'captions', camera: 'camera', webcam: 'camera', app: 'apps', apps: 'apps',
  language: 'language', date: 'date', time: 'date', 'date and time': 'date', background: 'background', wallpaper: 'background', mouse: 'mouse', touchpad: 'mouse',
  printer: 'printers', printers: 'printers', storage: 'storage'
}
const FOLDER_WORDS = /^(?:open|show|go to)(?: me)? (?:the |my )?(desktop|documents?|downloads?|pictures?|photos?|videos?|music) folder$|^(?:open|show|go to)(?: me)? (?:the |my )?(documents|downloads)$/

function readFixed(words: string): Action | null {
  const key = KEY_WORDS.find(([pattern]) => pattern.test(words))?.[1]
  if (key) return { type: 'press_key', key }
  const page = /^(?:open|show|go to|change)(?: me)? (?:the |my )?(.{1,30}?) settings?$/.exec(words)?.[1]
  if (page && Object.hasOwn(PAGE_WORDS, page)) return { type: 'open_settings', page: PAGE_WORDS[page]! }
  if (/^(?:connect to|turn on) (?:the )?(?:wifi|wi fi|bluetooth)$/.test(words)) return { type: 'open_settings', page: words.endsWith('bluetooth') ? 'bluetooth' : 'wifi' }
  const inFolder = FOLDER_WORDS.exec(words)
  const folder = inFolder && (inFolder[1] ?? inFolder[2]!)
  if (folder) return { type: 'open_folder', folder: (folder.startsWith('photo') ? 'pictures' : folder === 'music' || folder === 'desktop' ? folder : `${folder.replace(/s$/, '')}s`) as Folder }


  if (/^(?:(?:turn|make) (?:up the (?:volume|sound)|the (?:volume|sound) (?:up|louder)|it (?:up|louder)|it louder)|volume up|louder|increase the volume|raise the volume)$/.test(words))
    return { type: 'volume', change: 'up' }
  if (/^(?:(?:turn|make) (?:down the (?:volume|sound)|the (?:volume|sound) (?:down|quieter|lower)|it (?:down|quieter|lower))|volume down|quieter|lower the volume|decrease the volume)$/.test(words))
    return { type: 'volume', change: 'down' }
  if (/^(?:mute(?: (?:the )?(?:computer|sound|volume|it))?|turn off the (?:sound|volume)|turn the sound off)$/.test(words))
    return { type: 'volume', change: 'mute' }
  if (/^(?:unmute(?: (?:the )?(?:computer|sound|volume|it))?|turn on the (?:sound|volume)|turn the sound (?:back )?on)$/.test(words))
    return { type: 'volume', change: 'unmute' }

  const level = /^(?:set|change|turn|put) (?:the )?(?:volume|sound) (?:to|at) (.{1,30})$/.exec(words)
  if (level) {
    const n = readNumber(level[1]!)
    return n !== null && n <= 100 ? { type: 'set_volume', level: n } : null
  }

  if (/^close (?:(?:this|the|that)(?: (?:window|app|program))?|it|window|the current window)$/.test(words) && words !== 'close the')
    return { type: 'close_window' }

  if (/^copy(?: (?:this|that|it))?$/.test(words)) return { type: 'press_key', key: 'copy' }
  if (/^paste(?: (?:this|that|it|here))?$/.test(words)) return { type: 'press_key', key: 'paste' }
  if (/^select (?:all|everything)$/.test(words)) return { type: 'press_key', key: 'select_all' }
  if (/^save(?: (?:this|that|it|(?:the|this|my) (?:file|document|work)))?$/.test(words)) return { type: 'press_key', key: 'save' }
  if (/^(?:press|hit) (?:the )?enter(?: key)?$/.test(words)) return { type: 'press_key', key: 'enter' }
  if (/^(?:press|hit) (?:the )?escape(?: key)?$/.test(words)) return { type: 'press_key', key: 'escape' }
  if (/^(?:scroll|page) down$/.test(words)) return { type: 'press_key', key: 'scroll_down' }
  if (/^(?:scroll|page) up$/.test(words)) return { type: 'press_key', key: 'scroll_up' }
  if (/^go back$/.test(words)) return { type: 'press_key', key: 'go_back' }
  if (/^(?:open (?:a )?)?new tab$/.test(words)) return { type: 'press_key', key: 'new_tab' }
  if (/^(?:show|go to)(?: me)? (?:the |my )?desktop$/.test(words)) return { type: 'press_key', key: 'show_desktop' }
  if (/^undo(?: (?:that|this|it|the last (?:action|thing)))?$/.test(words)) return { type: 'undo' }
  return null
}

function readNamed(s: string): Action | null {
  // "Press" alone is too common a word, so it needs "button" or "link".
  const click =
    /^(?:click|tap)(?: on)? (?:the |my )?(.+?)(?: (?:button|link|tab|icon|box|checkbox|menu))?$/i.exec(s) ??
    /^(?:press|push|hit|select|choose)(?: on)? (?:the |my )?(.+?) (?:button|link|tab|icon|checkbox|menu)$/i.exec(s)
  if (click) {
    const n = name(click[1])
    return n && !/^(?:here|there|it|this|that|ok button|on|off|button|link|next to .*)$/i.test(n) ? { type: 'click', name: n } : null
  }

  const file =
    /^open (?:the |my |a )?file (?:called |named )?(.+)$/i.exec(s) ?? /^open (?:the |my )(.+?) (?:file|document|spreadsheet|presentation|photo|picture|video)$/i.exec(s)
  if (file) {
    const n = name(file[1])
    return n ? { type: 'open_file', name: n } : null
  }

  const back = /^(?:switch|go|change|move) (?:back )?to (?:the |my )?(.+?)(?: window| app)?$/i.exec(s)
  if (back) {
    const n = name(back[1])
    if (!n) return null
    if (/^go to /i.test(s) && siteUrl(n)) return { type: 'open_website', site: n }
    // "Go to the store" is about a place, not a window.
    if (/^(?:go|move) (?:back )?to (?:the|my) /i.test(s) && !/ (?:window|app)$/i.test(dropEndMarks(s))) return null
    if (/^(?:sleep|bed|work|school|home)$/i.test(n)) return null
    return { type: 'switch_window', target: n }
  }

  // Sign-Speak adds a "to" now and then. "Close to the store" is about a place.
  const close = /^(?:close|quit|exit) (to )?(the |my |your )?(.+?)( window| app| program)?$/i.exec(s)
  if (close) {
    const n = name(close[3])
    if (!n || ((close[1] || close[2]) && !close[4] && !THE_APPS.has(plain(n)))) return null
    return { type: 'close_window', target: n }
  }

  const open = /^(?:open|start|launch|run) (?:up )?(the |my |your |an? )?(.+?)( app| application| program| website| site)?$/i.exec(s)
  if (open) {
    const n = name(open[2])
    if (!n) return null
    if (fileEnding(n) && isSafeToOpen(n)) return { type: 'open_file', name: n }
    if (isKnownSite(n) || siteUrl(n)) return / app| application| program/.test(open[3] ?? '') ? { type: 'open_app', app: n } : { type: 'open_website', site: n }
    if (/site/.test(open[3] ?? '')) return null
    if (open[1] && !open[3] && !THE_APPS.has(plain(n))) return null
    return { type: 'open_app', app: n }
  }
  return null
}

/** Null means the rules do not know, so Claude may be asked. */
export function interpretWithRules(sentence: string): Interpretation | null {
  if (sentence.length > MAX_SENTENCE) return null
  const whole = tidy(sentence)
  if (!plain(whole)) return { kind: 'unclear', reason: 'empty' }

  // A line break or tab is never part of one signed sentence.
  if (/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(sentence.trim())) return { kind: 'unclear', reason: 'not_a_command' }
  // The whole sentence in quotes is someone's words, not a request.
  if (whole.startsWith('"')) return null

  const s = stripPolite(whole)
  const accept = (candidate: Action | null): Interpretation | null => {
    const parsed = candidate && ActionSchema.safeParse(candidate)
    return parsed?.success ? { kind: 'action', action: parsed.data, by: 'rules' } : null
  }

  const free = readFreeText(s) ?? readTyping(stripPolite(sentence.trim()))
  if (free) return accept(free)
  if (NEGATION.test(whole)) return { kind: 'unclear', reason: 'not_a_command' }
  if (/\?$/.test(whole) && s === whole) return null

  const command = dropEndMarks(s).replace(POLITE_END, '')
  // `plain` would drop the minus, and "-90" is not 90.
  const minus = /(?:^|\s)[-\u2010-\u2015\u2212]\s*\d/.test(command)
  return accept((minus ? null : readFixed(plain(command))) ?? readNamed(command))
}
