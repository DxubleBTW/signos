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

/** Every item that fits the name about as well as the best one, best first. An item can have several names. */
export function goodMatches<T>(name: string, items: T[], getNames: (item: T) => string[]): T[] {
  const query = plain(name).slice(0, 120)
  if (query.length < 2 || query.split(' ').every((w) => EMPTY_WORDS.has(w))) return []
  const ranked = items
    .map((item) => ({ item, score: Math.max(0, ...getNames(item).map((n) => score(query, plain(n).slice(0, 200)))) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  const top = ranked[0]?.score ?? 0
  return ranked.filter((x) => top - x.score < 0.05).map((x) => x.item)
}

/** The one item that clearly fits the name. Null when nothing fits, or when two fit about equally well. */
export function bestMatch<T>(name: string, items: T[], getName: (item: T) => string): T | null {
  const found = goodMatches(name, items, (i) => [getName(i)])
  return found.length === 1 ? found[0]! : null
}
