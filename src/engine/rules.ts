import { ActionSchema, type Action, type Interpretation } from '@shared/actions'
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

/** Commands that carry the user's own words. These may contain "and" or "not". */
function readFreeText(s: string): Action | null {
  const email = readEmail(s)
  if (email) return email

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

function readFixed(words: string): Action | null {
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
