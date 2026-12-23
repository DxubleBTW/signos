import type { Ledger } from './ledger'

/** Sign-Speak adds the cost of a sentence as soon as it ends, so this is about how late the budget can be noticed. */
export const CHECK_MS = 60_000
/** How soon to try again when a call could not be ended. */
const RETRY_MS = 30_000

interface WatchDeps {
  ledger: Ledger
  /** True when the call is over. */
  hangUp(id: string): Promise<boolean>
  /** Credits left for today and for the whole demo. */
  left(): Promise<number>
  now(): number
}

/** Ends calls that ran too long, and every call once the credits are used up. Returns when to look again. */
export async function watchCalls({ ledger, hangUp, left, now }: WatchDeps): Promise<number | null> {
  let end = ledger.dueCalls().due
  if (ledger.openCalls().length > end.length) {
    // Usage that cannot be read once is no reason to cut someone off. The time limit still holds.
    const credits = await left().catch(() => null)
    if (credits !== null && credits <= 0) end = ledger.openCalls()
  }
  const failed = new Set<string>()
  for (const id of end) {
    if (await hangUp(id)) ledger.endCall(id)
    else failed.add(id)
  }
  const { due, next } = ledger.dueCalls()
  // Another call ran out of time while this one waited for the network.
  if (due.some((id) => !failed.has(id))) return now()
  const times = [failed.size ? now() + RETRY_MS : null, next, next === null ? null : now() + CHECK_MS].filter((t) => t !== null)
  return times.length ? Math.min(...times) : null
}
