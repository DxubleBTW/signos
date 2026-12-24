import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Action } from '@shared/actions'
import type { MediaCommand } from '@shared/media'
import { defaultSettings, type Settings } from '@shared/settings'
import type { AppState } from '@shared/state'
import { createController, type ControllerDeps, type Prepared } from './controller'
import { ServerError } from './serverError'

let settings: Settings
let deps: ControllerDeps
let sent: MediaCommand[]
let ran: string[]
let prepare: ReturnType<typeof vi.fn>
let c: ReturnType<typeof createController>
let learned: string[]
/** Moves that the fake examples know. */
let known: string | null
let alike: string[]

const state = (): AppState => c.getState()
const settle = () => vi.advanceTimersByTimeAsync(0)
const session = { clientSecret: 's8k_cs_x', expiresAt: 1, iceServers: [], maxSeconds: 600, sessionsLeftToday: 5, fps: 30 }

beforeEach(() => {
  vi.useFakeTimers()
  settings = { ...defaultSettings, handsFree: true }
  sent = []
  ran = []
  learned = []
  alike = []
  known = null
  prepare = vi.fn(async (action: Action, target): Promise<Prepared> => ({
    ok: true,
    title: action.type,
    question: `${action.type}?`,
    targetWindow: target?.title ?? null,
    run: async () => {
      ran.push(action.type)
      return { ok: true, message: `Did ${action.type}.` }
    }
  }))
  deps = {
    settings: () => settings,
    hasAccess: () => true,
    server: {
      session: vi.fn(async () => session),
      registerCall: vi.fn(async () => undefined),
      endCall: vi.fn(async () => undefined),
      interpret: vi.fn(async () => null),
      feedback: vi.fn(async () => undefined),
      translate: vi.fn(async () => ({ text: 'Open Chrome.', segments: [] }))
    },
    examples: { match: () => known, alike: () => alike, learn: (sentence) => learned.push(sentence) > 0 },
    captureTarget: () => ({ id: 1n, title: 'Untitled - Notepad' }),
    prepare: prepare as never,
    media: (m) => sent.push(m),
    onState: () => undefined,
    onEvent: () => undefined
  }
  c = createController(deps)
})
afterEach(() => vi.useRealTimers())

async function listen(): Promise<void> {
  await c.startListening()
  c.onMedia({ type: 'call_opened', callId: 'call_1' })
  c.onMedia({ type: 'admitted' })
}
/** Sign-Speak gives every sentence its own id. */
let items = 0
async function sign(text: string, segments = [{ id: 'seg_1', text, start: 0, end: 1 }]): Promise<void> {
  const itemId = `sentence-${++items}`
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'partial', itemId, text: text.slice(0, 4) })
  c.onMedia({ type: 'signing_stopped' })
  c.onMedia({ type: 'final', itemId, text, segments, confidence: 0.6, delayMs: 900 })
  await settle()
}

describe('listening', () => {
  it('goes from idle through the waiting room to ready', async () => {
    const p = c.startListening()
    expect(state()).toMatchObject({ phase: 'connecting', listening: true })
    await p
    expect(sent[0]).toMatchObject({ type: 'connect', clientSecret: 's8k_cs_x', handsFree: true, fps: 30 })
    c.onMedia({ type: 'waiting', position: 2 })
    expect(state()).toMatchObject({ phase: 'waiting', queuePosition: 2 })
    c.onMedia({ type: 'admitted' })
    expect(state()).toMatchObject({ phase: 'ready', queuePosition: null })
  })
  it('asks for an access code first', async () => {
    deps.hasAccess = () => false
    await c.startListening()
    expect(state()).toMatchObject({ phase: 'failed', listening: false, fix: 'open_settings' })
    expect(deps.server.session).not.toHaveBeenCalled()
  })
  it('a stop during connecting wins over a late answer', async () => {
    const p = c.startListening()
    c.stopListening()
    await p
    expect(sent.filter((m) => m.type === 'connect')).toHaveLength(0)
    expect(state()).toMatchObject({ phase: 'idle', listening: false })
  })
  it('starting twice opens one session', async () => {
    await Promise.all([c.startListening(), c.startListening()])
    expect(deps.server.session).toHaveBeenCalledTimes(1)
  })
  it('tells the server about the call so it can end it', async () => {
    await listen()
    expect(deps.server.registerCall).toHaveBeenCalledWith('call_1')
  })
  it('stops by itself after three quiet minutes', async () => {
    await listen()
    await vi.advanceTimersByTimeAsync(180_001)
    expect(state()).toMatchObject({ phase: 'idle', listening: false })
    expect(state().message).toMatch(/3 minutes/)
    expect(sent.at(-1)).toEqual({ type: 'disconnect' })
  })
  it('a dropped connection says so and lets the user start again', async () => {
    await listen()
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'error', code: 'connection_lost', fatal: true })
    expect(state()).toMatchObject({ phase: 'failed', listening: false, fix: 'retry' })
    await c.startListening()
    expect(state().phase).toBe('connecting')
  })
  it('uses recording when live reading has no room', async () => {
    await c.startListening()
    c.onMedia({ type: 'error', code: 'waiting_timeout', fatal: true })
    expect(state()).toMatchObject({ mode: 'upload', phase: 'connecting', listening: true })
    expect(sent.at(-1)).toMatchObject({ type: 'open_recorder' })
    c.startSentence()
    expect(state().phase).toBe('connecting')
    c.onMedia({ type: 'recorder_ready' })
    expect(state()).toMatchObject({ mode: 'upload', phase: 'ready', listening: true })
    c.startSentence()
    expect(state().phase).toBe('signing')
    c.endSentence()
    c.onMedia({ type: 'recorded', mimeType: 'video/webm', data: new ArrayBuffer(3) })
    await settle()
    expect(state()).toMatchObject({ phase: 'review' })
    expect(state().transcript?.text).toBe('Open Chrome.')
  })
  it('shows a camera problem with its fix', async () => {
    await c.startListening()
    c.onMedia({ type: 'error', code: 'camera_denied', fatal: true })
    expect(state()).toMatchObject({ phase: 'failed', fix: 'camera_permission', listening: false })
  })
  it('explains a used-up daily limit', async () => {
    deps.server.session = vi.fn(async () => Promise.reject(new ServerError('daily_limit', 'This access code has reached its limit for today.')))
    await c.startListening()
    expect(state()).toMatchObject({ phase: 'failed', message: 'This access code has reached its limit for today.' })
  })
})

describe('a sentence', () => {
  it('shows words live, then the action, then runs it after the countdown', async () => {
    await listen()
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'partial', itemId: 'i', text: 'Open' })
    expect(state()).toMatchObject({ phase: 'signing', transcript: { text: 'Open', final: false } })
    c.onMedia({ type: 'signing_stopped' })
    expect(state().phase).toBe('finishing')
    c.onMedia({ type: 'final', itemId: 'i', text: 'Open Chrome.', segments: [], confidence: null, delayMs: null })
    await settle()
    expect(state()).toMatchObject({ phase: 'review', transcript: { text: 'Open Chrome.', final: true }, action: { needsYes: false } })
    expect(state().autoRunAt).toBe(Date.now() + 5000)
    await vi.advanceTimersByTimeAsync(4999)
    expect(ran).toEqual([])
    await vi.advanceTimersByTimeAsync(1)
    expect(ran).toEqual(['open_app'])
    expect(state()).toMatchObject({ phase: 'done', message: 'Did open_app.' })
    await vi.advanceTimersByTimeAsync(3000)
    expect(state()).toMatchObject({ phase: 'ready', message: 'Did open_app.' })
    expect(state().history[0]).toMatchObject({ outcome: 'done', sentence: 'Open Chrome.' })
  })
  it('has the avatar sign the question', async () => {
    await listen()
    await sign('Open Chrome')
    expect(sent.at(-1)).toEqual({ type: 'sign', text: 'open_app?' })
  })
  it('keeps the avatar quiet when it is off', async () => {
    settings.avatarOn = false
    await listen()
    await sign('Open Chrome')
    expect(sent.some((m) => m.type === 'sign')).toBe(false)
  })
  it('a risky action never runs by itself', async () => {
    await listen()
    await sign('Close Notepad')
    expect(state()).toMatchObject({ phase: 'confirm', autoRunAt: null, action: { needsYes: true } })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(ran).toEqual([])
    await c.confirm()
    expect(ran).toEqual(['close_window'])
  })
  it('with 0 seconds every action waits for Yes', async () => {
    settings.autoRunSeconds = 0
    await listen()
    await sign('Open Chrome')
    expect(state()).toMatchObject({ phase: 'review', autoRunAt: null })
    await vi.advanceTimersByTimeAsync(120_000)
    expect(ran).toEqual([])
  })
  it('a signed yes or no answers the question', async () => {
    await listen()
    await sign('Close Notepad')
    await sign('No.')
    expect(ran).toEqual([])
    expect(state().history[0]?.outcome).toBe('cancelled')
    await sign('Close Notepad')
    await sign('Yes.')
    expect(ran).toEqual(['close_window'])
  })
  it('signing stops the countdown, and unclear words keep the question open', async () => {
    await listen()
    await sign('Open Chrome')
    c.onMedia({ type: 'signing_started' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'review', autoRunAt: null })
    c.onMedia({ type: 'final', itemId: 'j', text: 'The weather is nice', segments: [], confidence: null, delayMs: null })
    await settle()
    expect(state()).toMatchObject({ phase: 'review', autoRunAt: null, action: { title: 'open_app' } })
    expect(state().message).toMatch(/yes or no/i)
  })
  it('another command replaces the one on screen', async () => {
    await listen()
    await sign('Close Notepad')
    await sign('Open Chrome')
    expect(state()).toMatchObject({ phase: 'review', action: { title: 'open_app' } })
    await vi.advanceTimersByTimeAsync(5000)
    expect(ran).toEqual(['open_app'])
  })
  it('talk that is not a command runs nothing', async () => {
    await listen()
    await sign('My sister is coming over')
    expect(state().phase).toBe('unclear')
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ran).toEqual([])
  })
  it('no words at all goes back to ready', async () => {
    await listen()
    await sign('  ')
    expect(state()).toMatchObject({ phase: 'ready' })
    expect(state().message).toBeTruthy()
  })
  it('stopping drops the action on screen', async () => {
    await listen()
    await sign('Open Chrome')
    c.stopListening()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'idle', action: null })
  })
  it('a slow answer for old words is thrown away', async () => {
    let answer: (a: Action) => void = () => undefined
    deps.server.interpret = vi.fn(() => new Promise<Action | null>((r) => (answer = r)))
    await listen()
    await sign('I feel like hearing music')
    expect(state().phase).toBe('thinking')
    await sign('Open Chrome')
    answer({ type: 'close_window' })
    await settle()
    expect(state()).toMatchObject({ phase: 'review', action: { title: 'open_app' } })
  })
  it("Claude's guess waits for Yes", async () => {
    deps.server.interpret = vi.fn(async (): Promise<Action> => ({ type: 'open_app', app: 'Spotify' }))
    await listen()
    await sign('I feel like hearing music')
    expect(state()).toMatchObject({ phase: 'confirm', action: { by: 'claude', needsYes: true } })
  })
  it('does not ask Claude when the user turned it off', async () => {
    settings.useClaude = false
    await listen()
    await sign('I feel like hearing music')
    expect(deps.server.interpret).not.toHaveBeenCalled()
    expect(state().phase).toBe('unclear')
  })
  it('an app that is not there becomes an editable problem, not a guess', async () => {
    prepare.mockResolvedValueOnce({ ok: false, message: 'I could not find an app called Photoshop.' })
    await listen()
    await sign('Open Photoshop')
    expect(state()).toMatchObject({ phase: 'unclear', message: 'I could not find an app called Photoshop.', action: null })
  })
  it('words that were still being read when the user pressed a button are dropped', async () => {
    await listen()
    await sign('Close Notepad.')
    c.onMedia({ type: 'signing_started' })
    await c.confirm()
    const after = state().phase
    c.onMedia({ type: 'signing_stopped' })
    c.onMedia({ type: 'final', itemId: 'j', text: 'Yes.', segments: [], confidence: 0.6, delayMs: 900 })
    await settle()
    expect(state().phase).toBe(after)
    expect(ran).toEqual(['close_window'])
    await sign('Open Chrome.')
    expect(state().action?.action.type).toBe('open_app')
  })
  it('two quick yeses run it once', async () => {
    await listen()
    await sign('Close Notepad')
    await Promise.all([c.confirm(), c.confirm()])
    expect(ran).toEqual(['close_window'])
  })
  it('a failed action says why', async () => {
    prepare.mockResolvedValueOnce({ ok: true, title: 't', question: 't?', targetWindow: null, run: async () => ({ ok: false, message: 'The window is gone.' }) })
    await listen()
    await sign('Close Notepad')
    await c.confirm()
    expect(state()).toMatchObject({ phase: 'failed', message: 'The window is gone.' })
  })
})

describe('editing', () => {
  it('holds the countdown, then shows the new action before running it', async () => {
    await listen()
    await sign('Open Crow')
    c.holdAutoRun()
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
    await c.editTranscript('Close Notepad')
    expect(state()).toMatchObject({ phase: 'confirm', transcript: { text: 'Close Notepad', edited: true, final: true } })
    expect(ran).toEqual([])
  })
  it('sends a correction only when the user opted in', async () => {
    await listen()
    await sign('Open Crow')
    await c.editTranscript('Open Chrome')
    expect((await c.sendFeedback('Open Chrome')).ok).toBe(false)
    expect(state().transcript?.canSendFeedback).toBe(false)
    settings.sendFeedback = true
    await sign('Open Crow')
    await c.editTranscript('Open Chrome')
    expect(state().transcript?.canSendFeedback).toBe(true)
    expect((await c.sendFeedback('Open Chrome')).ok).toBe(true)
    expect(deps.server.feedback).toHaveBeenCalledWith({ segmentId: 'seg_1', rating: 'bad', correction: 'Open Chrome' })
    expect(state().transcript?.canSendFeedback).toBe(false)
  })
  it('typing works without listening or an access code', async () => {
    deps.hasAccess = () => false
    c.accessChanged()
    await c.submitText('Open Chrome')
    expect(state()).toMatchObject({ phase: 'review', listening: false, mode: 'practice' })
    await vi.advanceTimersByTimeAsync(5000)
    expect(ran).toEqual(['open_app'])
    await vi.advanceTimersByTimeAsync(3000)
    expect(state().phase).toBe('idle')
  })
})

describe('undo', () => {
  const undoable = (needsYes: boolean) => ({
    ok: true, title: 'Open Chrome', question: '?', targetWindow: null,
    run: async () => ({ ok: true, message: 'Opened Chrome.', undo: { title: 'Close Chrome', needsYes, warnings: needsYes ? ['w'] : [], run: async () => (ran.push('undo'), { ok: true, message: 'Undone.' }) } })
  })
  it('undoes the last action once', async () => {
    prepare.mockResolvedValueOnce(undoable(false))
    await c.submitText('Open Chrome')
    await c.confirm()
    expect(state().canUndo).toBe(true)
    expect((await c.undo()).ok).toBe(true)
    expect(ran).toEqual(['undo'])
    expect(state().canUndo).toBe(false)
    expect(state().history[0]?.outcome).toBe('undone')
    expect((await c.undo()).ok).toBe(false)
  })
  it('asks first when undoing closes a window', async () => {
    prepare.mockResolvedValueOnce(undoable(true))
    await c.submitText('Open Chrome')
    await c.confirm()
    await c.submitText('Undo that')
    expect(state()).toMatchObject({ phase: 'confirm', action: { title: 'Close Chrome', needsYes: true } })
    expect(ran).toEqual([])
    await c.confirm()
    expect(ran).toEqual(['undo'])
  })
  it('says so when there is nothing to undo', async () => {
    await c.submitText('Undo')
    expect(state()).toMatchObject({ phase: 'unclear' })
    expect(state().message).toMatch(/nothing to undo/i)
  })
})

describe('test clips', () => {
  it('plays a clip in place of the camera with a synthetic label', async () => {
    c.useClip({ url: 'signos-clip://sample/1', synthetic: true })
    expect(state()).toMatchObject({ source: 'clip', synthetic: true })
    await listen()
    expect(sent[0]).toMatchObject({ type: 'connect', clipUrl: 'signos-clip://sample/1' })
    c.useClip({ url: 'signos-clip://sample/2', synthetic: true })
    expect(sent.at(-1)).toEqual({ type: 'play_clip', clipUrl: 'signos-clip://sample/2' })
    expect(state().listening).toBe(true)
    c.useCamera()
    expect(state()).toMatchObject({ source: 'camera', synthetic: false })
  })
  it('goes back to the camera after Stop', async () => {
    c.useClip({ url: 'signos-clip://sample/1', synthetic: true })
    await listen()
    c.stopListening()
    expect(state()).toMatchObject({ source: 'camera', synthetic: false, listening: false })
    await listen()
    expect(sent.findLast((m) => m.type === 'connect')).toMatchObject({ clipUrl: null })
  })
  it('keeps listening, now to the camera, when the user leaves a clip', async () => {
    c.useClip({ url: 'signos-clip://sample/1', synthetic: true })
    await listen()
    c.useCamera()
    await settle()
    expect(state()).toMatchObject({ source: 'camera', synthetic: false, listening: true })
    expect(sent.findLast((m) => m.type === 'connect')).toMatchObject({ clipUrl: null })
  })
  it('does not turn the camera on for someone who was not listening', async () => {
    c.useClip({ url: 'signos-clip://sample/1', synthetic: true })
    c.useCamera()
    await settle()
    expect(state().listening).toBe(false)
  })
})

const start = () => c.onMedia({ type: 'signing_started' })
const stop = () => c.onMedia({ type: 'signing_stopped' })
const partial = (itemId: string, text: string) => c.onMedia({ type: 'partial', itemId, text })
async function final(itemId: string, text: string, id = `seg_${itemId}`): Promise<void> {
  c.onMedia({ type: 'final', itemId, text, segments: [{ id, text, start: 0, end: 1 }], confidence: 0.6, delayMs: 900 })
  await settle()
}
/** An action that ends when the test says so. */
function slow(title: string, more: { undo?: boolean; needsYes?: boolean } = {}) {
  let finish: (r: { ok: boolean; message: string }) => void = () => undefined
  let signal: AbortSignal | undefined
  prepare.mockResolvedValueOnce({
    ok: true, title, question: `${title}?`, targetWindow: null,
    run: (s: AbortSignal) => {
      signal = s
      return new Promise((r) => (finish = (x) => r({ ...x, ...(more.undo && { undo: { title: `Undo ${title}`, needsYes: more.needsYes ?? false, warnings: [], run: async () => (ran.push(`undo ${title}`), { ok: true, message: `Undid ${title}.` }) } }) })))
    }
  } as Prepared)
  return { finish: async (ok = true) => (finish({ ok, message: `${title} ended.` }), settle()), stopped: () => signal?.aborted }
}

describe('an answer belongs to one offer', () => {
  it('every offer has a new number, and yes only counts with the right one', async () => {
    await c.submitText('Close Notepad')
    const first = state().action!.id
    await c.submitText('Close Notepad')
    const second = state().action!.id
    expect(second).not.toBe(first)
    await c.confirm(first)
    expect(ran).toEqual([])
    expect(state().phase).toBe('confirm')
    await c.confirm(second)
    expect(ran).toEqual(['close_window'])
  })
  it('a yes that began under an offer that Undo replaced is ignored', async () => {
    prepare.mockResolvedValueOnce({ ok: true, title: 'Open Chrome', question: '?', targetWindow: null, run: async () => ({ ok: true, message: '', undo: { title: 'Close Chrome', needsYes: true, warnings: ['w'], run: async () => (ran.push('undo'), { ok: true, message: '' }) } }) })
    await listen()
    await sign('Open Chrome')
    await c.confirm()
    await sign('Close Notepad')
    start()
    await c.undo()
    expect(state().action?.title).toBe('Close Chrome')
    stop()
    await final('j', 'Yes.')
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'confirm', action: { title: 'Close Chrome' } })
  })
  it('a yes that began before the offer appeared is ignored, and the question stays', async () => {
    await listen()
    start()
    partial('a', 'Close')
    stop()
    start()
    await final('a', 'Close Notepad')
    expect(state().phase).toBe('confirm')
    stop()
    await final('b', 'Yes.')
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'confirm', action: { title: 'close_window' } })
    await sign('Yes.')
    expect(ran).toEqual(['close_window'])
  })
  it('other words that began before the offer are a new command', async () => {
    deps.server.interpret = vi.fn(async (): Promise<Action> => ({ type: 'open_app', app: 'Spotify' }))
    await listen()
    start()
    partial('a', 'Close')
    stop()
    start()
    await final('a', 'Close Notepad')
    stop()
    await final('b', 'I feel like hearing music')
    expect(state()).toMatchObject({ phase: 'confirm', action: { title: 'open_app' }, transcript: { text: 'I feel like hearing music' } })
    expect(state().history[0]).toMatchObject({ title: 'close_window', outcome: 'cancelled', sentence: 'Close Notepad' })
  })
  it('an offer that shows up while the user signs does not run by itself', async () => {
    await listen()
    start()
    partial('a', 'Open')
    stop()
    start()
    await final('a', 'Open Chrome')
    expect(state()).toMatchObject({ phase: 'review', autoRunAt: null })
    await vi.advanceTimersByTimeAsync(9000)
    expect(ran).toEqual([])
  })
  it.each(['edited', 'typed'])('words that are %s drop the sentence that is being read', async (how) => {
    await listen()
    await sign('Close Notepad')
    start()
    await (how === 'edited' ? c.editTranscript('Close Word') : c.submitText('Close Word'))
    stop()
    await final('j', 'Open Chrome')
    expect(state()).toMatchObject({ phase: 'confirm', action: { title: 'close_window' }, transcript: { text: 'Close Word' } })
  })
  it('one sentence without final words does not spoil the answers after it', async () => {
    await listen()
    start()
    stop()
    await sign('Close Notepad')
    expect(state().phase).toBe('confirm')
    start()
    stop()
    await vi.advanceTimersByTimeAsync(1500)
    start()
    partial('y', 'Yes')
    stop()
    await final('y', 'Yes.')
    // These could be late words from before the question, so SignOS asks again, once.
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'confirm', message: expect.stringMatching(/again/i) })
    await sign('Yes.')
    expect(ran).toEqual(['close_window'])
  })
  it('a sentence whose final words never come does not hang', async () => {
    await listen()
    start()
    stop()
    expect(state().phase).toBe('finishing')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(state()).toMatchObject({ phase: 'ready', message: expect.stringMatching(/no words/i) })
  })
  it('a lost sentence leaves the one being signed now alone', async () => {
    await listen()
    start()
    stop()
    await vi.advanceTimersByTimeAsync(9000)
    start()
    partial('b', 'Open')
    await vi.advanceTimersByTimeAsync(2000)
    expect(state()).toMatchObject({ phase: 'signing', transcript: { text: 'Open' } })
  })
  it('a refused sentence is over at once', async () => {
    await listen()
    start()
    c.onMedia({ type: 'signing_refused' })
    expect(state()).toMatchObject({ phase: 'ready', signing: false })
  })
  it('a new command uses the window that was in front when its sentence began', async () => {
    let front = { id: 1n, title: 'Notepad' }
    deps.captureTarget = () => front
    await listen()
    await sign('Close Notepad')
    front = { id: 2n, title: 'Word' }
    start()
    front = { id: 3n, title: 'Chrome' }
    stop()
    await final('j', 'Type hello')
    expect(prepare).toHaveBeenLastCalledWith({ type: 'type_text', text: 'hello' }, { id: 2n, title: 'Word' })
  })
})

describe('undo belongs to one action', () => {
  it('refuses when another action ran since the question', async () => {
    const first = slow('A', { undo: true, needsYes: true })
    await c.submitText('Open Chrome')
    void c.confirm()
    await first.finish()
    const second = slow('B', { undo: true })
    await c.submitText('Open Chrome')
    void c.confirm()
    await c.submitText('Undo')
    expect(state().action?.title).toBe('Undo A')
    await second.finish()
    await c.confirm()
    expect(ran).toEqual([])
    expect(state()).toMatchObject({ phase: 'failed', message: 'Another action ran since then, so nothing was undone.', canUndo: true })
    await c.undo()
    expect(ran).toEqual(['undo B'])
  })
  it('a slow action that ends late takes nothing from the newer one', async () => {
    const first = slow('A', { undo: true })
    await c.submitText('Open Chrome')
    void c.confirm()
    const second = slow('B', { undo: true })
    await c.submitText('Open Chrome')
    void c.confirm()
    await second.finish()
    expect(state()).toMatchObject({ phase: 'done', message: 'B ended.', canUndo: true })
    await first.finish()
    expect(state()).toMatchObject({ phase: 'done', message: 'B ended.', canUndo: true })
    expect(state().history.map((h) => [h.title, h.canUndo])).toEqual([['A', false], ['B', true]])
    await c.undo()
    expect(ran).toEqual(['undo B'])
  })
})

describe('stopping an action that was confirmed', () => {
  const endings: [string, () => unknown][] = [
    ['Stop listening', () => c.stopListening()],
    ['No', () => c.cancel()],
    ['a lost connection', () => c.onMedia({ type: 'error', code: 'connection_lost', fatal: true })],
    ['the switch to recording', () => c.onMedia({ type: 'error', code: 'overloaded', fatal: true })],
    ['the camera', () => c.useCamera()],
    ['three quiet minutes', () => vi.advanceTimersByTimeAsync(180_001)]
  ]
  it.each(endings)('%s stops it', async (_, end) => {
    const action = slow('A')
    await listen()
    await sign('Open Chrome')
    void c.confirm()
    await settle()
    expect(action.stopped()).toBe(false)
    await end()
    expect(action.stopped()).toBe(true)
    await action.finish(false)
    expect(state().history[0]).toMatchObject({ title: 'A', outcome: 'cancelled' })
    expect(state().phase).not.toBe('running')
  })
  it('No goes back to listening and says what happened', async () => {
    const action = slow('A')
    await listen()
    await sign('Open Chrome')
    void c.confirm()
    c.cancel()
    await action.finish(false)
    expect(state()).toMatchObject({ phase: 'ready', action: null, message: 'A ended.' })
  })
  it('stops an undo as well', async () => {
    let signal: AbortSignal | undefined
    prepare.mockResolvedValueOnce({ ok: true, title: 'A', question: '?', targetWindow: null, run: async () => ({ ok: true, message: '', undo: { title: 'U', needsYes: false, warnings: [], run: (s: AbortSignal) => ((signal = s), new Promise(() => undefined)) } }) })
    await c.submitText('Open Chrome')
    await c.confirm()
    void c.undo()
    c.stopListening()
    expect(signal?.aborted).toBe(true)
  })
  it('hiding drops a typed question and its countdown when not listening', async () => {
    await c.submitText('Open Chrome')
    expect(state().autoRunAt).not.toBeNull()
    c.stopListening()
    expect(state()).toMatchObject({ phase: 'idle', action: null, autoRunAt: null })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
  })
})

describe('while a sentence is being signed', () => {
  it('says so in every phase, also while a question is open', async () => {
    await listen()
    expect(state().signing).toBe(false)
    start()
    expect(state()).toMatchObject({ phase: 'signing', signing: true })
    stop()
    expect(state().signing).toBe(false)
    await final('i', 'Close Notepad')
    start()
    expect(state()).toMatchObject({ phase: 'confirm', signing: true })
    stop()
    expect(state()).toMatchObject({ phase: 'confirm', signing: false })
  })
  it('stays true when the sentence was dropped but the user still signs', async () => {
    await listen()
    start()
    partial('a', 'Close')
    stop()
    start()
    await c.submitText('Open Chrome')
    await final('a', 'Close Notepad')
    expect(state().signing).toBe(true)
    stop()
    expect(state().signing).toBe(false)
  })
  it('works the same for recordings', async () => {
    await c.startListening()
    c.onMedia({ type: 'error', code: 'overloaded', fatal: true })
    c.onMedia({ type: 'recorder_ready' })
    c.startSentence()
    expect(state().signing).toBe(true)
    c.endSentence()
    expect(state().signing).toBe(false)
    c.onMedia({ type: 'recorded', mimeType: 'video/webm', data: new ArrayBuffer(3) })
    await settle()
    c.startSentence()
    expect(state()).toMatchObject({ phase: 'review', signing: true })
    // The recorder stops by itself after a while.
    stop()
    expect(state().signing).toBe(false)
  })
  it.each([
    ['stop', () => c.stopListening()],
    ['a lost connection', () => c.onMedia({ type: 'error', code: 'connection_lost', fatal: true })],
    ['the switch to recording', () => c.onMedia({ type: 'error', code: 'overloaded', fatal: true })],
    ['the end of the call', () => c.onMedia({ type: 'ended', reason: 'hung_up' })],
    ['the quiet limit', () => vi.advanceTimersByTimeAsync(180_001)],
    ['the time limit', () => vi.advanceTimersByTimeAsync(600_001)]
  ] as [string, () => unknown][])('%s ends it', async (_, end) => {
    await listen()
    start()
    await end()
    expect(state().signing).toBe(false)
  })
})

describe('recording', () => {
  beforeEach(async () => {
    await listen()
    c.onMedia({ type: 'error', code: 'overloaded', fatal: true })
    c.onMedia({ type: 'recorder_ready' })
  })
  const record = () => {
    c.startSentence()
    c.endSentence()
    c.onMedia({ type: 'recorded', mimeType: 'video/webm', data: new ArrayBuffer(3) })
  }
  it('says when a recording broke, and lets the user go on', async () => {
    c.startSentence()
    c.onMedia({ type: 'error', code: 'recording_failed', fatal: false })
    expect(state()).toMatchObject({ phase: 'failed', signing: false, listening: true, message: 'That sentence could not be recorded. Sign it again.' })
    record()
    await settle()
    expect(state().phase).toBe('review')
  })
  it('keeps an open question when the recorded answer broke or could not be read', async () => {
    record()
    await settle()
    c.startSentence()
    c.onMedia({ type: 'error', code: 'recording_failed', fatal: false })
    expect(state()).toMatchObject({ phase: 'review', message: 'That sentence could not be recorded. Sign it again.' })
    deps.server.translate = vi.fn(async () => Promise.reject(new Error('x')))
    record()
    await settle()
    expect(state()).toMatchObject({ phase: 'review', message: 'That recording could not be read. Sign it again.' })
  })
  it('a slow translation may take longer than live words', async () => {
    let done: (r: { text: string; segments: [] }) => void = () => undefined
    deps.server.translate = vi.fn(() => new Promise<{ text: string; segments: [] }>((r) => (done = r)))
    record()
    await vi.advanceTimersByTimeAsync(40_000)
    expect(state().phase).toBe('finishing')
    done({ text: 'Open Chrome.', segments: [] })
    await settle()
    expect(state().phase).toBe('review')
  })
  it('does not send a recording that the user already dropped', async () => {
    c.startSentence()
    await c.submitText('Open Chrome')
    c.endSentence()
    c.onMedia({ type: 'recorded', mimeType: 'video/webm', data: new ArrayBuffer(3) })
    expect(deps.server.translate).not.toHaveBeenCalled()
  })
  it('a question from before the switch is gone and cannot run', async () => {
    c.stopListening()
    await listen()
    await sign('Open Chrome')
    c.onMedia({ type: 'error', code: 'overloaded', fatal: true })
    expect(state()).toMatchObject({ phase: 'connecting', action: null, autoRunAt: null })
    c.onMedia({ type: 'recorder_ready' })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
  })
})

describe('the end of a call', () => {
  it.each([
    ['stop', () => c.stopListening()],
    ['a lost connection', () => c.onMedia({ type: 'error', code: 'connection_lost', fatal: true })],
    ['the switch to recording', () => c.onMedia({ type: 'error', code: 'overloaded', fatal: true })]
  ] as [string, () => unknown][])('%s tells the server once', async (_, end) => {
    deps.server.endCall = vi.fn(async () => Promise.reject(new Error('offline')))
    await listen()
    end()
    await settle()
    c.stopListening()
    await settle()
    expect(deps.server.endCall).toHaveBeenCalledTimes(1)
    expect(deps.server.endCall).toHaveBeenCalledWith('call_1')
  })
  it('waits until the server knows the call', async () => {
    let known: () => void = () => undefined
    deps.server.registerCall = vi.fn(() => new Promise<void>((r) => (known = r)))
    await listen()
    c.stopListening()
    await settle()
    expect(deps.server.endCall).not.toHaveBeenCalled()
    known()
    await settle()
    expect(deps.server.endCall).toHaveBeenCalledTimes(1)
  })
  it('says nothing about a call that never opened', async () => {
    await c.startListening()
    c.stopListening()
    await settle()
    expect(deps.server.endCall).not.toHaveBeenCalled()
  })
})

describe('what the screen needs to know', () => {
  it('gives the whole text when the title is cut', async () => {
    const long = 'word '.repeat(30).trim()
    await c.submitText(`Type ${long}`)
    expect(state().action?.details).toEqual([{ label: 'Text', text: long }])
    await c.submitText('Open Chrome')
    expect(state().action?.details).toEqual([])
  })
  it('passes the program of the window to the safety check', async () => {
    prepare.mockResolvedValueOnce({ ok: true, title: 't', question: 't?', targetWindow: 'Eingabeaufforderung', program: 'cmd', run: async () => ({ ok: true, message: '' }) })
    await c.submitText('Type dir')
    expect(state().action?.warnings[0]).toMatch(/runs commands/)
  })
  it('a correction goes to the sentence on screen, not to an unclear answer after it', async () => {
    settings.sendFeedback = true
    await listen()
    start()
    stop()
    await final('a', 'Open Crow', 'seg_a')
    start()
    stop()
    await final('b', 'The weather is nice', 'seg_b')
    expect(state().transcript?.text).toBe('Open Crow')
    await c.editTranscript('Open Chrome')
    await c.sendFeedback('Open Chrome')
    expect(deps.server.feedback).toHaveBeenCalledWith({ segmentId: 'seg_a', rating: 'bad', correction: 'Open Chrome' })
  })
  it('a correction that takes long does not touch the next sentence', async () => {
    settings.sendFeedback = true
    let sentIt: () => void = () => undefined
    deps.server.feedback = vi.fn(() => new Promise<void>((r) => (sentIt = r)))
    await listen()
    await sign('Open Crow', [{ id: 'seg_a', text: 'x', start: 0, end: 1 }])
    const sending = c.sendFeedback('Open Chrome')
    await sign('Open Wort', [{ id: 'seg_b', text: 'x', start: 0, end: 1 }])
    sentIt()
    await sending
    expect(state().transcript?.canSendFeedback).toBe(true)
    void c.sendFeedback('Open Word')
    expect(deps.server.feedback).toHaveBeenLastCalledWith({ segmentId: 'seg_b', rating: 'bad', correction: 'Open Word' })
  })
  it('there is nothing to correct once the words are cleared', async () => {
    settings.sendFeedback = true
    await listen()
    await sign('My sister is coming over')
    c.cancel()
    expect((await c.sendFeedback('Open Chrome')).ok).toBe(false)
    expect(deps.server.feedback).not.toHaveBeenCalled()
  })
  it('an action that breaks at once does not hang', async () => {
    prepare.mockResolvedValueOnce({ ok: true, title: 't', question: 't?', targetWindow: null, run: () => { throw new Error('x') } } as Prepared)
    await c.submitText('Open Chrome')
    await c.confirm().catch(() => undefined)
    expect(state().phase).toBe('failed')
  })
  it('knows when another app has the hotkey', async () => {
    expect(state().hotkeyTaken).toBe(false)
    c.hotkeyTaken(true)
    await listen()
    c.stopListening()
    expect(state().hotkeyTaken).toBe(true)
    c.hotkeyTaken(false)
    expect(state().hotkeyTaken).toBe(false)
  })
})

it('does not apply late words from the previous question to a new one', async () => {
  await listen()
  await c.submitText('press enter')
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'signing_stopped' })
  await vi.advanceTimersByTimeAsync(1100)
  await c.submitText('close notepad')
  expect(state().phase).toBe('confirm')
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'partial', itemId: 'old', text: 'ye' })
  c.onMedia({ type: 'final', itemId: 'old', text: 'yes', segments: [], confidence: 1, delayMs: 1200 })
  await settle()
  expect(ran).toEqual([])
})

it.each([1100, 5999, 6000, 9000, 20_000])('does not take a yes that comes %i ms late for another question', async (ms) => {
  await listen()
  await c.submitText('press enter')
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'signing_stopped' })
  await vi.advanceTimersByTimeAsync(ms)
  await c.submitText('close notepad')
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'partial', itemId: 'old', text: 'ye' })
  c.onMedia({ type: 'final', itemId: 'old', text: 'yes', segments: [], confidence: 1, delayMs: ms })
  await settle()
  expect(ran).toEqual([])
})

it('one sentence without words does not make every later question ask twice', async () => {
  await listen()
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'signing_stopped' })
  await vi.advanceTimersByTimeAsync(1500)
  for (let i = 0; i < 5; i++) {
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'partial', itemId: `c${i}`, text: 'Close' })
    await vi.advanceTimersByTimeAsync(400)
    c.onMedia({ type: 'partial', itemId: `c${i}`, text: 'Close Notepad' })
    c.onMedia({ type: 'signing_stopped' })
    await vi.advanceTimersByTimeAsync(1500)
    c.onMedia({ type: 'final', itemId: `c${i}`, text: 'Close Notepad', segments: [], confidence: 1, delayMs: 1500 })
    await settle()
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'signing_stopped' })
    await vi.advanceTimersByTimeAsync(1000)
    c.onMedia({ type: 'final', itemId: `y${i}`, text: 'Yes', segments: [], confidence: 1, delayMs: 1000 })
    await settle()
    expect(ran).toHaveLength(i + 1)
    await vi.advanceTimersByTimeAsync(3000)
  }
})

it('tries again to tell the server about a call, and hangs up when it cannot', async () => {
  deps.server.registerCall = vi.fn(async () => Promise.reject(new Error('offline')))
  await listen()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(deps.server.registerCall).toHaveBeenCalledTimes(3)
  expect(state()).toMatchObject({ phase: 'failed', listening: false })
})

it('goes on when the server hears about the call on the second try', async () => {
  let n = 0
  deps.server.registerCall = vi.fn(async () => (n++ ? undefined : Promise.reject(new Error('offline'))))
  await listen()
  await vi.advanceTimersByTimeAsync(10_000)
  expect(deps.server.registerCall).toHaveBeenCalledTimes(2)
  expect(state().listening).toBe(true)
})

it('rejects a line break in a final transcript before typing', async () => {
  await listen()
  await sign('type hello\nworld')
  expect(state().action).toBeNull()
})

it.each(['stop', 'camera', 'expiry'])('ignores a pending clip answer after %s', async mode => {
  c.useClip({ url: 'signos-clip://a', synthetic: true })
  if (mode === 'expiry') deps.server.session = async () => ({ ...session, maxSeconds: 2 })
  await listen()
  await c.submitText('close notepad')
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'partial', itemId: 'old', text: 'ye' })
  c.onMedia({ type: 'signing_stopped' })
  if (mode === 'stop') c.stopListening()
  else if (mode === 'camera') c.useCamera()
  else await vi.advanceTimersByTimeAsync(2000)
  c.onMedia({ type: 'final', itemId: 'old', text: 'yes', segments: [], confidence: 1, delayMs: 900 })
  await settle()
  expect(ran).toEqual([])
})

describe('how the hands moved', () => {
  const hands = [[[{ x: 0.5, y: 0.5 }]]]
  async function signMoving(text: string): Promise<void> {
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'signing_stopped', hands })
    c.onMedia({ type: 'final', itemId: `moving-${++items}`, text, segments: [], confidence: 0.6, delayMs: 900 })
    await settle()
  }
  const yes = async () => {
    await c.confirm(state().action!.id)
    await settle()
  }

  it('finds the command that Sign-Speak misread, and always asks', async () => {
    known = 'Open Chrome.'
    await listen()
    await signMoving('Sophomore.')
    expect(state()).toMatchObject({ phase: 'confirm', autoRunAt: null, action: { by: 'moves', needsYes: true }, transcript: { text: 'Open Chrome.', heard: 'Sophomore.', final: true } })
    await vi.advanceTimersByTimeAsync(20_000)
    expect(ran).toEqual([])
    await yes()
    expect(ran).toEqual(['open_app'])
    expect(state().history[0]!.sentence).toBe('Open Chrome.')
  })
  it('finds it when no words came at all', async () => {
    known = 'Open Chrome.'
    await listen()
    await signMoving('')
    expect(state()).toMatchObject({ phase: 'confirm', transcript: { text: 'Open Chrome.', heard: '' } })
  })
  it('offers the most similar sentences when it is not sure, but not for typed words', async () => {
    alike = ['Open Netflix.', 'Open YouTube.']
    await listen()
    await signMoving('Open the door.')
    expect(state()).toMatchObject({ phase: 'unclear', alike: ['Open Netflix.', 'Open YouTube.'] })
    await c.submitText('the door')
    expect(state()).toMatchObject({ phase: 'unclear', alike: [] })
  })
  it('learns from a Yes', async () => {
    await listen()
    await signMoving('Open Chrome.')
    await yes()
    expect(learned).toEqual(['Open Chrome.'])
  })
  it('learns the words the user put right, not the ones that were read', async () => {
    await listen()
    await signMoving('Sophomore.')
    await c.editTranscript('open Chrome')
    await yes()
    expect(learned).toEqual(['open Chrome'])
  })
  it('learns nothing without a Yes, from a failure, from typing, from a generated clip, or when it is off', async () => {
    await listen()
    await signMoving('Open Chrome.')
    await vi.advanceTimersByTimeAsync(5000)
    expect(ran).toEqual(['open_app'])

    await signMoving('Open Chrome.')
    c.cancel()

    await c.submitText('open Chrome')
    await yes()

    settings.learnSigns = false
    await signMoving('Open Chrome.')
    await yes()
    settings.learnSigns = true

    prepare.mockResolvedValueOnce({ ok: true, title: 't', question: 'q?', targetWindow: null, run: async () => ({ ok: false, message: 'no' }) })
    await signMoving('Open Chrome.')
    await yes()

    c.useClip({ url: 'signos-clip://sample/x', synthetic: true })
    await listen()
    await signMoving('Open Chrome.')
    await yes()
    expect(learned).toEqual([])
  })
  it('compares nothing with words the user typed or changed', async () => {
    known = 'Close Chrome.'
    await listen()
    await signMoving('Hello there.')
    await c.editTranscript('blue sky')
    expect(state().phase).toBe('unclear')
  })
})

describe('adversarial movement and answer sequences', () => {
  const hands = [[[{ x: 0.5, y: 0.5 }]]]
  function stop(moved = hands) {
    c.onMedia({ type: 'signing_started' })
    c.onMedia({ type: 'signing_stopped', hands: moved })
  }
  async function finish(text: string, itemId = 'item') {
    c.onMedia({ type: 'final', itemId, text, segments: [], confidence: 1, delayMs: 900 })
    await settle()
  }

  it('requires Yes after picking a movement suggestion in DidYouMean', async () => {
    await listen()
    alike = ['Open Chrome.']
    stop()
    await finish('Sophomore.')
    await c.editTranscript(state().alike[0]!.replace(/\.$/, ''))
    await vi.advanceTimersByTimeAsync(6000)
    expect(ran).toEqual([])
  })

  it('withholds movement suggestions for negated words', async () => {
    await listen()
    alike = ['Open Chrome.']
    stop()
    await finish('Never open Chrome.')
    expect(state().alike).toEqual([])
  })

  it('retains synthetic provenance when the selected clip changes before Yes', async () => {
    c.useClip({ url: 'signos-clip://sample/1', synthetic: true })
    await listen()
    stop()
    await finish('Open Chrome.')
    c.useClip({ url: 'signos-clip://chosen/2', synthetic: false })
    await c.confirm(state().action!.id)
    expect(learned).toEqual([])
  })

  it('does not label the first silent take with the final from the second take', async () => {
    await listen()
    const learn = vi.spyOn(deps.examples, 'learn')
    stop()
    await vi.advanceTimersByTimeAsync(1500)
    stop([[[{ x: 0.9, y: 0.1 }]]])
    await finish('Open Chrome.', 'second')
    if (state().action) await c.confirm(state().action!.id)
    expect(learn).not.toHaveBeenCalledWith('Open Chrome.', hands)
  })

  it('cannot replay a final Yes for a new offer', async () => {
    await listen()
    await c.submitText('Open Chrome.')
    stop()
    await finish('Yes.', 'answer-one')
    await c.submitText('Open Notepad.')
    stop()
    await finish('Yes.', 'answer-one')
    expect(ran).toHaveLength(1)
  })
})
