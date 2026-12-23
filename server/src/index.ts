import { DurableObject } from 'cloudflare:workers'
import { API, createApp } from './app'
import { createAskModel } from './claude'
import { Ledger, type Limit } from './ledger'

interface Env {
  LIMITS: DurableObjectNamespace<LimitsObject>
  SIGN_SPEAK_API_KEY: string
  ANTHROPIC_API_KEY: string
  ACCESS_CODES: string
  /** 4 credits are $1. */
  TOTAL_CREDITS: string
  TOTAL_SINCE: string
}

/** How soon to try again when a call could not be ended. */
const RETRY_MS = 30_000

const log = (entry: Record<string, string | number | null>) => console.log(JSON.stringify(entry))

/** One object for the whole server. It also hangs up calls that run past their time limit. */
export class LimitsObject extends DurableObject<Env> {
  private ledger = new Ledger(this.ctx.storage.kv)

  use(code: string, kind: string, limit: Limit) {
    return this.ledger.use(code, kind, limit)
  }
  left(code: string, kind: string, limit: Limit) {
    return this.ledger.left(code, kind, limit)
  }
  wrongCode(ip: string) {
    return this.ledger.wrongCode(ip)
  }
  blocked(ip: string) {
    return this.ledger.blocked(ip)
  }
  reserve(amount: number, cap: number) {
    return this.ledger.reserve(amount, cap)
  }
  settle(reserved: number, actual: number) {
    this.ledger.settle(reserved, actual)
  }
  openSession(label: string, credits: number, left: number, until: number) {
    return this.ledger.openSession(label, credits, left, until)
  }
  closeSession(label: string) {
    this.ledger.closeSession(label)
  }
  async trackCall(label: string, id: string, endAt: number) {
    if (!this.ledger.trackCall(label, id, endAt)) return false
    const set = await this.ctx.storage.getAlarm()
    if (set === null || set > endAt) await this.ctx.storage.setAlarm(endAt)
    return true
  }
  ownsCall(label: string, id: string) {
    return this.ledger.ownsCall(label, id)
  }
  endCall(id: string) {
    this.ledger.endCall(id)
  }
  own(label: string, id: string) {
    this.ledger.own(label, id)
  }
  owns(label: string, id: string) {
    return this.ledger.owns(label, id)
  }
  override async alarm() {
    let failed = false
    for (const id of this.ledger.dueCalls().due) {
      const res = await fetch(`${API}/realtime/calls/${id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${this.env.SIGN_SPEAK_API_KEY}` }
      }).catch(() => null)
      log({ event: 'call_time_limit', status: res?.status ?? null })
      if (res && (res.ok || res.status === 404 || res.status === 410)) this.ledger.endCall(id)
      else failed = true
    }
    const { next } = this.ledger.dueCalls()
    const again = failed ? Date.now() + RETRY_MS : null
    const at = [next, again].filter((t) => t !== null)
    if (at.length) await this.ctx.storage.setAlarm(Math.min(...at))
  }
}

export default {
  fetch(request: Request, env: Env) {
    const app = createApp({
      signSpeakKey: env.SIGN_SPEAK_API_KEY,
      accessCodes: env.ACCESS_CODES ?? '',
      fetch: (input, init) => fetch(input, init),
      askModel: createAskModel(env.ANTHROPIC_API_KEY),
      limits: env.LIMITS.get(env.LIMITS.idFromName('all')),
      log,
      now: Date.now,
      totalCredits: Number(env.TOTAL_CREDITS) || 0,
      totalSince: Date.parse(env.TOTAL_SINCE) || 0
    })
    return app.fetch(request)
  }
} satisfies ExportedHandler<Env>
