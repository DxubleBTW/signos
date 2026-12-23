import { plain } from './text'

const KNOWN: Record<string, string> = {
  youtube: 'www.youtube.com',
  google: 'www.google.com',
  gmail: 'mail.google.com',
  'google docs': 'docs.google.com',
  'google drive': 'drive.google.com',
  'google maps': 'www.google.com/maps',
  'google calendar': 'calendar.google.com',
  facebook: 'www.facebook.com',
  instagram: 'www.instagram.com',
  reddit: 'www.reddit.com',
  twitter: 'x.com',
  linkedin: 'www.linkedin.com',
  wikipedia: 'www.wikipedia.org',
  amazon: 'www.amazon.com',
  netflix: 'www.netflix.com',
  github: 'github.com',
  tiktok: 'www.tiktok.com',
  espn: 'www.espn.com',
  'sign speak': 'www.sign-speak.com',
  signspeak: 'www.sign-speak.com'
}

const LOCAL_ENDINGS = new Set(['local', 'localhost', 'internal', 'lan', 'home', 'corp', 'test', 'example', 'invalid', 'onion', 'arpa'])
/** File endings that could be mistaken for a site. */
const FILE_ENDINGS = new Set(['pdf', 'doc', 'docx', 'txt', 'zip', 'exe', 'bat', 'cmd', 'ps', 'js', 'xls', 'xlsx', 'ppt', 'pptx', 'png', 'jpg', 'jpeg', 'csv', 'msi', 'mov'])
const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/

export function isKnownSite(site: string): boolean {
  return Object.hasOwn(KNOWN, plain(site))
}

/** An https address for a known site name or a plain domain. Paths, ports, logins and addresses by number are refused. */
export function siteUrl(site: string): string | null {
  const words = plain(site)
  if (Object.hasOwn(KNOWN, words)) return new URL(`https://${KNOWN[words]}`).href

  const host = site
    .trim()
    .toLowerCase()
    .replace(/^https:\/\//, '')
    .replace(/\/$/, '')
  if (host.length > 100) return null
  const labels = host.split('.')
  const ending = labels.at(-1) ?? ''
  if (labels.length < 2 || !/^[a-z]{2,24}$/.test(ending)) return null
  if (LOCAL_ENDINGS.has(ending) || FILE_ENDINGS.has(ending)) return null
  if (!labels.every((l) => LABEL.test(l) && !l.startsWith('xn--'))) return null
  return `https://${host}/`
}
