import { plain } from './text'

const EMPTY_WORDS = new Set(['the', 'a', 'an', 'my', 'app', 'window', 'file', 'program', 'and', 'of', 'to'])

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]!
}

function score(query: string, name: string): number {
  if (query === name) return 1
  const q = query.replaceAll(' ', '')
  const n = name.replaceAll(' ', '')
  if (q === n) return 0.98
  const nameWords = new Set(name.split(' '))
  if (query.split(' ').every((w) => nameWords.has(w))) return 0.9
  if (q.length >= 5 && Math.abs(q.length - n.length) <= 3) {
    const likeness = 1 - distance(q, n) / Math.max(q.length, n.length)
    if (likeness >= 0.8) return likeness * 0.9
  }
  return 0
}

/** The one item that clearly fits the name. Null when nothing fits, or when two different names fit equally well. */
export function bestMatch<T>(name: string, items: T[], getName: (item: T) => string): T | null {
  const query = plain(name).slice(0, 120)
  if (query.length < 2 || query.split(' ').every((w) => EMPTY_WORDS.has(w))) return null
  const ranked = items
    .map((item) => ({ item, name: plain(getName(item)).slice(0, 200) }))
    .map((x) => ({ ...x, score: score(query, x.name) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  const top = ranked[0]
  if (!top) return null
  const rival = ranked.find((x) => x.name !== top.name)
  return rival && top.score - rival.score < 0.05 ? null : top.item
}
