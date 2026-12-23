import { readFileSync } from 'node:fs'

const events = [
  'connect', 'call_opened', 'admitted', 'signing_started', 'partial',
  'signing_stopped', 'final', 'action_shown', 'avatar_started', 'error'
] as const
type Event = typeof events[number]
type Entry = { run: string; t: number; event: Event }

const labels = {
  connectToAdmitted: 'connect -> admitted',
  signingStartedToFirstPartial: 'signing_started -> first partial',
  signingStoppedToFinal: 'signing_stopped -> final',
  finalToActionShown: 'final -> action_shown',
  actionShownToAvatarStarted: 'action_shown -> avatar_started'
}
type Metric = keyof typeof labels
type Run = {
  last: number
  reachedFinal: boolean
  connected?: number
  sentence: { started?: number; stopped?: number; final?: number; shown?: number }
}

function parseLine(line: string): Entry | null {
  try {
    const value = JSON.parse(line)
    if (typeof value?.run !== 'string' || !value.run.trim() ||
        !Number.isSafeInteger(value.t) || value.t < 0 || !events.includes(value.event)) return null
    return value
  } catch {
    return null
  }
}

// Median averages the middle pair. P95 uses nearest rank. All times are in ms.
function stats(values: number[]) {
  const count = values.length
  if (!count) return { count, median: null, p95: null }
  values.sort((a, b) => a - b)
  const left = values[Math.floor((count - 1) / 2)]!
  const right = values[Math.floor(count / 2)]!
  return { count, median: (left + right) / 2, p95: values[Math.ceil(count * 0.95) - 1]! }
}

export function report(jsonl: string) {
  const runs = new Map<string, Run>()
  const samples: Record<Metric, number[]> = {
    connectToAdmitted: [],
    signingStartedToFirstPartial: [],
    signingStoppedToFinal: [],
    finalToActionShown: [],
    actionShownToAvatarStarted: []
  }
  let brokenLines = 0
  let clockResets = 0

  // Preserve log order. Pair each endpoint once, within the same run and sentence.
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue
    const entry = parseLine(line)
    if (!entry) {
      brokenLines++
      continue
    }
    const { run, event, t } = entry
    let state = runs.get(run)
    if (!state) {
      state = { last: t, reachedFinal: false, sentence: {} }
      runs.set(run, state)
    }
    if (t < state.last) {
      clockResets++
      delete state.connected
      state.sentence = {}
    }
    state.last = t
    const s = state.sentence
    switch (event) {
      case 'connect':
        state.connected = t
        state.sentence = {}
        break
      case 'admitted':
        if (state.connected !== undefined) samples.connectToAdmitted.push(t - state.connected)
        delete state.connected
        break
      case 'signing_started':
        state.sentence = { started: t }
        break
      case 'partial':
        if (s.started !== undefined) samples.signingStartedToFirstPartial.push(t - s.started)
        delete s.started
        break
      case 'signing_stopped':
        state.sentence = { started: s.started, stopped: t }
        break
      case 'final':
        state.reachedFinal = true
        if (s.stopped !== undefined) samples.signingStoppedToFinal.push(t - s.stopped)
        state.sentence = { final: t }
        break
      case 'action_shown':
        if (s.final !== undefined) samples.finalToActionShown.push(t - s.final)
        state.sentence = { shown: t }
        break
      case 'avatar_started':
        if (s.shown !== undefined) samples.actionShownToAvatarStarted.push(t - s.shown)
        state.sentence = {}
        break
      case 'error':
        delete state.connected
        state.sentence = {}
        break
      case 'call_opened':
        break
    }
  }

  const metrics = {} as Record<Metric, ReturnType<typeof stats>>
  for (const key of Object.keys(labels) as Metric[]) metrics[key] = stats(samples[key])
  const runsWithoutFinal = [...runs].filter(([, state]) => !state.reachedFinal).map(([id]) => id)
  return { metrics, runsWithoutFinal, brokenLines, clockResets }
}

export function formatTable(result: ReturnType<typeof report>): string {
  const rows = ['Interval                          Count  Median (ms)    P95 (ms)']
  for (const key of Object.keys(labels) as Metric[]) {
    const { count, median, p95 } = result.metrics[key]
    rows.push(labels[key].padEnd(33) + String(count).padStart(6) +
      String(median ?? '-').padStart(13) + String(p95 ?? '-').padStart(12))
  }
  const missing = result.runsWithoutFinal
  rows.push('Runs without final (' + missing.length + ') ' + JSON.stringify(missing))
  rows.push('Broken lines ' + result.brokenLines + '    Clock resets ' + result.clockResets)
  return rows.join('\n')
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const files = args.filter((arg) => arg !== '--json')
  if (files.length !== 1 || files[0]!.startsWith('--')) {
    console.error('Usage: node tools/latency/report.ts <file.jsonl> [--json]')
    process.exitCode = 1
  } else {
    try {
      const result = report(readFileSync(files[0]!, 'utf8'))
      console.log(args.includes('--json') ? JSON.stringify(result) : formatTable(result))
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error))
      process.exitCode = 1
    }
  }
}
