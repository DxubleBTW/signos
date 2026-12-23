import { describe, expect, it } from 'vitest'
import { formatTable, report } from '../../tools/latency/report'

function log(...entries: [number, string, string?][]) {
  return entries.map(([t, event, run = 'a']) => JSON.stringify({ t, event, run })).join('\r\n')
}

const empty = { count: 0, median: null, p95: null }
const single = (ms: number) => ({ count: 1, median: ms, p95: ms })

describe('latency report', () => {
  it('pairs all five intervals in milliseconds, ignoring call_opened and later partials', () => {
    const result = report(log(
      [0, 'connect'], [20, 'call_opened'], [80, 'admitted'], [100, 'signing_started'],
      [115, 'partial'], [125, 'partial'], [180, 'signing_stopped'], [215, 'final'],
      [225, 'action_shown'], [265, 'avatar_started']
    ))
    expect(result.metrics).toEqual({
      connectToAdmitted: single(80),
      signingStartedToFirstPartial: single(15),
      signingStoppedToFinal: single(35),
      finalToActionShown: single(10),
      actionShownToAvatarStarted: single(40)
    })
    expect(result.runsWithoutFinal).toEqual([])
  })

  it('starts fresh for repeated sentences and averages the middle two samples', () => {
    const { metrics } = report(log(
      [10, 'signing_started'], [17, 'partial'], [18, 'partial'], [20, 'signing_stopped'], [30, 'final'],
      [31, 'signing_started'], [33, 'partial'], [35, 'signing_stopped'], [40, 'final']
    ))
    expect(metrics.signingStartedToFirstPartial).toEqual({ count: 2, median: 4.5, p95: 7 })
    expect(metrics.signingStoppedToFinal).toEqual({ count: 2, median: 7.5, p95: 10 })
  })

  it('uses nearest rank for p95 after numeric sorting', () => {
    const lines = Array.from({ length: 20 }, (_, i) =>
      log([100 * i, 'final'], [100 * i + 20 - i, 'action_shown']))
    expect(report(lines.join('\n')).metrics.finalToActionShown).toEqual({ count: 20, median: 10.5, p95: 19 })
  })

  it('isolates interleaved runs even with unrelated clocks', () => {
    const result = report(log(
      [1000, 'connect'], [10, 'connect', 'b'], [12, 'admitted', 'b'], [1020, 'admitted']
    ))
    expect(result.metrics.connectToAdmitted).toEqual({ count: 2, median: 11, p95: 20 })
    expect(result.clockResets).toBe(0)
  })

  it('lists each run that never reached final only once', () => {
    const result = report(log(
      [1, 'connect'], [2, 'error'], [3, 'connect'], [4, 'final', 'b'],
      [5, 'signing_started', 'b'], [6, 'partial', '__proto__']
    ))
    expect(result.runsWithoutFinal).toEqual(['a', '__proto__'])
  })

  it('skips malformed records and blank lines without losing good pairs', () => {
    const lines = [
      log([1, 'connect']), '', '  ', '{', 'null', '[]', '{"t":1,"event":"final"}',
      '{"t":"12","event":"final","run":"a"}', log([2, 'unknown']), log([3, 'final', ' ']),
      log([4, 'admitted'])
    ]
    const result = report(lines.join('\n'))
    expect(result.brokenLines).toBe(7)
    expect(result.metrics.connectToAdmitted).toEqual(single(3))
    expect(result.runsWithoutFinal).toEqual(['a'])
  })

  it('discards incomplete pairs at a clock reversal and resumes with the current event', () => {
    const result = report(log(
      [100, 'signing_stopped'], [90, 'final'], [95, 'action_shown'], [100, 'avatar_started']
    ))
    expect(result.clockResets).toBe(1)
    expect(result.metrics.signingStoppedToFinal).toEqual(empty)
    expect(result.metrics.finalToActionShown).toEqual(single(5))
    expect(result.runsWithoutFinal).toEqual([])
  })

  it('does not borrow a missing endpoint from the next sentence', () => {
    const { metrics } = report(log(
      [0, 'signing_stopped'], [1, 'signing_started'], [2, 'final'],
      [3, 'signing_started'], [4, 'action_shown'], [5, 'signing_started'], [6, 'avatar_started']
    ))
    expect(metrics.signingStoppedToFinal).toEqual(empty)
    expect(metrics.finalToActionShown).toEqual(empty)
    expect(metrics.actionShownToAvatarStarted).toEqual(empty)
  })

  it('does not pair across a failed connection', () => {
    expect(report(log([10, 'connect'], [11, 'error'], [12, 'admitted'])).metrics.connectToAdmitted).toEqual(empty)
  })

  it('accepts a first partial after signing stops but before final', () => {
    const result = report(log([0, 'signing_started'], [1, 'signing_stopped'], [4, 'partial'], [5, 'final']))
    expect(result.metrics.signingStartedToFirstPartial).toEqual(single(4))
  })

  it('counts zero latency and consumes an endpoint only once', () => {
    const result = report(log([0, 'action_shown'], [0, 'avatar_started'], [1, 'avatar_started']))
    expect(result.metrics.actionShownToAvatarStarted).toEqual(single(0))
  })

  it('renders empty intervals without invented durations', () => {
    const result = report('')
    for (const value of Object.values(result.metrics)) expect(value).toEqual(empty)
    expect(formatTable(result).match(/\s0\s+-\s+-$/gm)).toHaveLength(5)
  })
})
