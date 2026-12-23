/** Sentences that look like the one SignOS could not use. The user picks one, and it still shows what it does before it runs. */
export interface Known {
  apps: string[]
  /** Shortcut phrases. */
  phrases: string[]
  /** Sentences that worked before. */
  past: string[]
}

const LIKE_ENOUGH = 0.45
const COMMON = ['Turn the volume up', 'Turn the volume down', 'Mute the sound', 'Show the desktop', 'Scroll down', 'Go back', 'Undo that', 'Open YouTube']

const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(the|a|my)\b/g, '').replace(/\s+/g, ' ').trim()

/** How much two texts share, from 0 to 1, by pairs of letters. */
export function likeness(a: string, b: string): number {
  const pairs = (s: string) => Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)).filter((p) => !p.includes(' '))
  const left = pairs(plain(a))
  const right = pairs(plain(b))
  if (!left.length || !right.length) return 0
  const pool = [...right]
  let same = 0
  for (const p of left) {
    const i = pool.indexOf(p)
    if (i < 0) continue
    pool.splice(i, 1)
    same++
  }
  return (2 * same) / (left.length + right.length)
}

export function suggest(text: string, { apps, phrases, past }: Known): string[] {
  const verb = /^(open|close|switch to)\b\s*(.*)$/.exec(plain(text))
  const lead = verb ? verb[1]!.charAt(0).toUpperCase() + verb[1]!.slice(1) : ''
  const scored = [
    // The verb matches by definition, so only the name is compared.
    ...(verb?.[2] ? apps.map((app) => ({ s: `${lead} ${app}`, like: likeness(verb[2]!, app) })) : []),
    ...[...phrases, ...past, ...COMMON].map((s) => ({ s, like: likeness(text, s) }))
  ]
  const best = scored.filter(({ s, like }) => like >= LIKE_ENOUGH && plain(s) !== plain(text)).sort((a, b) => b.like - a.like)
  return [...new Set(best.map(({ s }) => s))].slice(0, 3)
}
