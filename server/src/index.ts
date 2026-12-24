import { DurableObject } from 'cloudflare:workers'
import { API, createApp, creditsLeft, hangUp } from './app'
import { createAskModel } from './claude'
import { Ledger, type Limit } from './ledger'
import { CHECK_MS, watchCalls } from './watch'

interface Env {
  LIMITS: DurableObjectNamespace<LimitsObject>
  SIGN_SPEAK_API_KEY: string
  ANTHROPIC_API_KEY: string
  ACCESS_CODES: string
  /** 4 credits are $1. */
  TOTAL_CREDITS: string
  TOTAL_SINCE: string
  /** Pages on these addresses may call the server, for the live test on the website. */
  SITE_ORIGINS: string
}

const log = (entry: Record<string, string | number | null>) => console.log(JSON.stringify(entry))

/** One object for the whole server. It also hangs up calls that run past their time limit or past the budget. */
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
  openSession(label: string, credits: number, left: number, until: number, most: number) {
    return this.ledger.openSession(label, credits, left, until, most)
  }
  holdRecording(label: string, id: string, credits: number, left: number, until: number) {
    return this.ledger.holdRecording(label, id, credits, left, until)
  }
  dropRecording(id: string) {
    this.ledger.dropRecording(id)
  }
  closeSession(label: string) {
    this.ledger.closeSession(label)
  }
  async trackCall(label: string, id: string, endAt: number) {
    if (!this.ledger.trackCall(label, id, endAt)) return false
    const set = await this.ctx.storage.getAlarm()
    const at = Math.min(endAt, Date.now() + CHECK_MS)
    if (set === null || set > at) await this.ctx.storage.setAlarm(at)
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
    const key = this.env.SIGN_SPEAK_API_KEY
    const next = await watchCalls({
      ledger: this.ledger,
      hangUp: async (id) => {
        const over = await hangUp(fetch, key, id)
        log({ event: 'call_ended_by_server', over: String(over) })
        return over
      },
      left: () =>
        creditsLeft(
          async (path, schema) => {
            const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(20_000) })
            return schema.parse(await res.json())
          },
          totals(this.env)
        ),
      now: Date.now
    })
    if (next !== null) await this.ctx.storage.setAlarm(next)
  }
}

const totals = (env: Env) => ({ now: Date.now(), totalCredits: Number(env.TOTAL_CREDITS) || 0, totalSince: Date.parse(env.TOTAL_SINCE) || 0 })

export default {
  fetch(request: Request, env: Env) {
    const app = createApp({
      signSpeakKey: env.SIGN_SPEAK_API_KEY,
      accessCodes: env.ACCESS_CODES ?? '',
      fetch: (input, init) => fetch(input, init),
      askModel: createAskModel(env.ANTHROPIC_API_KEY),
      limits: env.LIMITS.get(env.LIMITS.idFromName('all')),
      log,
      ...totals(env),
      siteOrigins: env.SITE_ORIGINS ?? '',
      now: Date.now
    })
    return app.fetch(request)
  }
} satisfies ExportedHandler<Env>
