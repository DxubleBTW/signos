/** Counts use and money. All limits live here, in one Durable Object, so parallel requests cannot slip past them. */

export interface Store {
  get<T>(key: string): T | undefined
  put(key: string, value: unknown): void
}

export interface Limit {
  perCode: number
  total: number
}

const WRONG_CODE_LIMIT = 10
const WRONG_CODE_WINDOW_MS = 15 * 60_000

export class Ledger {
  constructor(
    private store: Store,
    private now: () => number = Date.now
  ) {}

  private day(): string {
    return new Date(this.now()).toISOString().slice(0, 10)
  }

  /** Takes one use, or refuses. One record per kind, replaced each day. */
  use(code: string, kind: string, limit: Limit): { ok: boolean; left: number } {
    const day = this.day()
    const saved = this.store.get<{ day: string; counts: Record<string, number> }>(`use:${kind}`)
    const counts = saved?.day === day ? saved.counts : {}
    const mine = counts[code] ?? 0
    const all = Object.values(counts).reduce((a, b) => a + b, 0)
    const left = Math.max(0, Math.min(limit.perCode - mine, limit.total - all))
    if (left === 0) return { ok: false, left: 0 }
    this.store.put(`use:${kind}`, { day, counts: { ...counts, [code]: mine + 1 } })
    return { ok: true, left: left - 1 }
  }

  left(code: string, kind: string, limit: Limit): number {
    const saved = this.store.get<{ day: string; counts: Record<string, number> }>(`use:${kind}`)
    const counts = saved?.day === this.day() ? saved.counts : {}
    const all = Object.values(counts).reduce((a, b) => a + b, 0)
    return Math.max(0, Math.min(limit.perCode - (counts[code] ?? 0), limit.total - all))
  }

  private recentWrong(): Record<string, number[]> {
    const since = this.now() - WRONG_CODE_WINDOW_MS
    const kept: Record<string, number[]> = {}
    for (const [ip, times] of Object.entries(this.store.get<Record<string, number[]>>('wrong') ?? {})) {
      const recent = times.filter((t) => t > since)
      if (recent.length) kept[ip] = recent
    }
    return kept
  }

  wrongCode(ip: string): void {
    const wrong = this.recentWrong()
    wrong[ip] = [...(wrong[ip] ?? []), this.now()].slice(-WRONG_CODE_LIMIT)
    // Keep the record small if many addresses guess at once.
    this.store.put('wrong', Object.fromEntries(Object.entries(wrong).slice(-500)))
  }

  blocked(ip: string): boolean {
    return (this.recentWrong()[ip]?.length ?? 0) >= WRONG_CODE_LIMIT
  }

  /** Claude spending in millionths of a dollar, for the life of the server. */
  spent(): number {
    return this.store.get<number>('spent') ?? 0
  }

  reserve(amount: number, cap: number): boolean {
    if (this.spent() + amount > cap) return false
    this.store.put('spent', this.spent() + amount)
    return true
  }

  settle(reserved: number, actual: number): void {
    this.store.put('spent', Math.max(0, this.spent() - reserved + actual))
  }

  trackCall(id: string, endAt: number): void {
    this.store.put('calls', { ...this.store.get<Record<string, number>>('calls'), [id]: endAt })
  }

  /** Calls past their time limit. Each is returned once. */
  dueCalls(): { due: string[]; next: number | null } {
    const calls = Object.entries(this.store.get<Record<string, number>>('calls') ?? {})
    const due = calls.filter(([, t]) => t <= this.now()).map(([id]) => id)
    const rest = calls.filter(([, t]) => t > this.now())
    this.store.put('calls', Object.fromEntries(rest))
    return { due, next: rest.length ? Math.min(...rest.map(([, t]) => t)) : null }
  }
}
