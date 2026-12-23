/** Counts use and money. All limits live here, in one Durable Object, so parallel requests cannot slip past them. */

export interface Store {
  get<T>(key: string): T | undefined
  put(key: string, value: unknown): void
}

export interface Limit {
  perCode: number
  total: number
}

interface OpenSession {
  label: string
  credits: number
  until: number
  /** The call that uses it. Null until the app reports one. */
  call?: string | null
}
interface TrackedCall {
  label: string
  endAt: number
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

  /** Counts a wrong code. True when this address had already used up its tries. */
  wrongCode(ip: string): boolean {
    const wrong = this.recentWrong()
    const over = (wrong[ip]?.length ?? 0) >= WRONG_CODE_LIMIT
    wrong[ip] = [...(wrong[ip] ?? []), this.now()].slice(-WRONG_CODE_LIMIT)
    // Keep the record small if many addresses guess at once.
    this.store.put('wrong', Object.fromEntries(Object.entries(wrong).slice(-500)))
    return over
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

  private sessions(): OpenSession[] {
    return (this.store.get<OpenSession[]>('sessions') ?? []).filter((s) => s.until > this.now())
  }
  private calls(): Record<string, TrackedCall> {
    return this.store.get<Record<string, TrackedCall>>('tracked') ?? {}
  }

  /**
   * Holds credit for a session until `until`, or until its call ends when one is tracked.
   * False if that would pass what is left, or if this code already has `most` sessions that never connected.
   */
  openSession(label: string, credits: number, left: number, until: number, most = Infinity): boolean {
    const open = this.sessions()
    if (open.reduce((sum, s) => sum + s.credits, 0) + credits > left) return false
    if (open.filter((s) => s.label === label && !s.call).length >= most) return false
    this.store.put('sessions', [...open, { label, credits, until, call: null }])
    return true
  }

  /** Gives back the credit of a session that never got a call. */
  closeSession(label: string): void {
    const open = this.sessions()
    const at = open.findLastIndex((s) => s.label === label && !s.call)
    this.store.put('sessions', open.filter((_, i) => i !== at))
  }

  /**
   * Holds credit for a recording until its cost shows up in the usage. SignOS records when a live session did not
   * connect, so a session of the same code that waits for a call does not stand in the way.
   */
  holdRecording(label: string, id: string, credits: number, left: number, until: number): boolean {
    const all = this.sessions()
    const open = all.filter((s) => s.call || s.label !== label)
    if (open.reduce((sum, s) => sum + s.credits, 0) + credits > left) return false
    this.store.put('sessions', [...all, { label, credits, until, call: id }])
    return true
  }

  /** Gives back the credit of a recording that Sign-Speak refused. */
  dropRecording(id: string): void {
    this.store.put('sessions', this.sessions().filter((s) => s.call !== id))
  }

  /** Watches a call. A call that is already watched keeps its deadline. */
  trackCall(label: string, id: string, endAt: number): boolean {
    const calls = this.calls()
    if (calls[id]) return calls[id].label === label
    const open = this.sessions()
    const at = open.findIndex((s) => s.label === label && !s.call)
    if (at < 0) return false
    this.store.put('sessions', open.map((s, i) => (i === at ? { ...s, call: id, until: Math.max(s.until, endAt) } : s)))
    this.store.put('tracked', { ...calls, [id]: { label, endAt } })
    return true
  }

  ownsCall(label: string, id: string): boolean {
    return this.calls()[id]?.label === label
  }

  endCall(id: string): void {
    const { [id]: ended, ...rest } = this.calls()
    if (!ended) return
    this.store.put('tracked', rest)
    this.store.put('sessions', this.sessions().filter((s) => s.call !== id))
  }

  openCalls(): string[] {
    return Object.keys(this.calls())
  }

  /** Calls past their time limit. Each stays here until `endCall`, so a failed hang-up is tried again. */
  dueCalls(): { due: string[]; next: number | null } {
    const calls = Object.entries(this.calls())
    const later = calls.filter(([, c]) => c.endAt > this.now())
    return { due: calls.filter(([, c]) => c.endAt <= this.now()).map(([id]) => id), next: later.length ? Math.min(...later.map(([, c]) => c.endAt)) : null }
  }

  /** Remembers which code a recording belongs to. Only the newest 300 are kept. */
  own(label: string, id: string): void {
    this.store.put('owned', [...(this.store.get<[string, string][]>('owned') ?? []), [id, label]].slice(-300))
  }
  owns(label: string, id: string): boolean {
    return (this.store.get<[string, string][]>('owned') ?? []).some(([i, l]) => i === id && l === label)
  }
}
