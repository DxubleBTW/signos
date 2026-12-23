import { DurableObject } from 'cloudflare:workers'
import { API, createApp } from './app'
import { createAskModel } from './claude'
import { Ledger, type Limit } from './ledger'

interface Env {
  LIMITS: DurableObjectNamespace<LimitsObject>
  SIGN_SPEAK_API_KEY: string
  ANTHROPIC_API_KEY: string
  ACCESS_CODES: string
}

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
    this.ledger.wrongCode(ip)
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
  async trackCall(id: string, endAt: number) {
    this.ledger.trackCall(id, endAt)
    const set = await this.ctx.storage.getAlarm()
    if (set === null || set > endAt) await this.ctx.storage.setAlarm(endAt)
  }
  override async alarm() {
    const { due, next } = this.ledger.dueCalls()
    if (next !== null) await this.ctx.storage.setAlarm(next)
    for (const id of due) {
      const res = await fetch(`${API}/realtime/calls/${id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${this.env.SIGN_SPEAK_API_KEY}` }
      }).catch(() => null)
      log({ event: 'call_time_limit', status: res?.status ?? null })
    }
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
      now: Date.now
    })
    return app.fetch(request)
  }
} satisfies ExportedHandler<Env>
