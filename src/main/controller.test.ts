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

const state = (): AppState => c.getState()
const settle = () => vi.advanceTimersByTimeAsync(0)
const session = { clientSecret: 's8k_cs_x', expiresAt: 1, iceServers: [], maxSeconds: 600, sessionsLeftToday: 5 }

beforeEach(() => {
  vi.useFakeTimers()
  settings = { ...defaultSettings, handsFree: true }
  sent = []
  ran = []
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
      interpret: vi.fn(async () => null),
      feedback: vi.fn(async () => undefined),
      translate: vi.fn(async () => ({ text: 'Open Chrome.', segments: [] }))
    },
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
async function sign(text: string, segments = [{ id: 'seg_1', text, start: 0, end: 1 }]): Promise<void> {
  c.onMedia({ type: 'signing_started' })
  c.onMedia({ type: 'partial', itemId: 'i', text: text.slice(0, 4) })
  c.onMedia({ type: 'signing_stopped' })
  c.onMedia({ type: 'final', itemId: 'i', text, segments, confidence: 0.6, delayMs: 900 })
  await settle()
}

describe('listening', () => {
  it('goes from idle through the waiting room to ready', async () => {
    const p = c.startListening()
    expect(state()).toMatchObject({ phase: 'connecting', listening: true })
    await p
    expect(sent[0]).toMatchObject({ type: 'connect', clientSecret: 's8k_cs_x', handsFree: true })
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
    expect(state()).toMatchObject({ mode: 'upload', phase: 'ready', listening: true })
    expect(sent.at(-1)).toMatchObject({ type: 'open_recorder' })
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
})
