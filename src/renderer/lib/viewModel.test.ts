import { describe, expect, it } from 'vitest'
import { initialState, type ActionView, type AppState, type Phase } from '@shared/state'
import { countdown, overlayView, yesWords, type ViewOptions } from './viewModel'

const opts: ViewOptions = { handsFree: true, avatarOn: true, hotkey: 'Control+Alt+S', autoRunSeconds: 5 }
const st = (patch: Partial<AppState>): AppState => ({ ...initialState, ...patch })

const closeNotepad: ActionView = {
  id: 1,
  details: [],
  action: { type: 'close_window', target: 'Notepad' },
  title: 'Close Notepad',
  question: 'Close Notepad?',
  warnings: ['Unsaved work may be lost.'],
  needsYes: true,
  by: 'rules'
}
const typeHello: ActionView = {
  id: 2,
  details: [],
  action: { type: 'type_text', text: 'hello' },
  title: 'Type "hello"',
  question: 'Type "hello"?',
  warnings: [],
  needsYes: false,
  by: 'rules'
}
const final = { text: 'close notepad', final: true, edited: false, canSendFeedback: true }

const ALL: Phase[] = ['idle', 'connecting', 'waiting', 'ready', 'signing', 'finishing', 'thinking', 'review', 'confirm', 'running', 'done', 'unclear', 'failed']

describe('overlayView', () => {
  it('gives every phase a heading and an announcement', () => {
    for (const phase of ALL) {
      const v = overlayView(st({ phase, listening: phase !== 'idle', action: typeHello, transcript: final }), opts)
      expect(v.heading, phase).not.toBe('')
      expect(v.announce, phase).not.toBe('')
    }
  })

  it('uses listening, not the phase, for the frame and the start or stop button', () => {
    const typedWhileIdle = overlayView(st({ phase: 'review', listening: false, action: typeHello, transcript: final }), opts)
    expect(typedWhileIdle.frame).toBe('off')
    expect(typedWhileIdle.status).toBe('Not listening')
    expect(typedWhileIdle.showStart).toBe(true)
    expect(typedWhileIdle.showStop).toBe(false)

    const done = overlayView(st({ phase: 'done', listening: true, message: 'Opened Chrome.' }), opts)
    expect(done.frame).toBe('live')
    expect(done.status).toBe('Listening')
    expect(done.showStop).toBe(true)

    expect(overlayView(st({ phase: 'waiting', listening: true }), opts).frame).toBe('starting')
  })

  it('marks words that may change as not final, and never announces them', () => {
    const v = overlayView(st({ phase: 'signing', listening: true, transcript: { text: 'open no', final: false, edited: false, canSendFeedback: false } }), opts)
    expect(v.words).toMatchObject({ text: 'open no', final: false, editable: false })
    expect(v.announce).not.toContain('open no')
  })

  it('announces final words once they are final', () => {
    const v = overlayView(st({ phase: 'thinking', listening: true, transcript: { ...final, text: 'open notepad' } }), opts)
    expect(v.announce).toContain('open notepad')
  })

  it('builds a confirm view with warnings, a named Yes and editable words', () => {
    const v = overlayView(st({ phase: 'confirm', listening: true, action: closeNotepad, transcript: final }), opts)
    expect(v.decision).toMatchObject({ kind: 'confirm', yes: 'Yes, close it', warnings: ['Unsaved work may be lost.'] })
    expect(v.heading).toBe('Close Notepad?')
    expect(v.words?.editable).toBe(true)
    expect(v.announce).toContain('Warning: Unsaved work may be lost.')
  })

  it('shows where typing goes, or says the window has no name', () => {
    expect(overlayView(st({ phase: 'review', action: typeHello, targetWindow: 'Untitled - Notepad' }), opts).goesTo).toBe('Untitled - Notepad')
    expect(overlayView(st({ phase: 'review', action: typeHello, targetWindow: null }), opts).goesTo).toBe('a window with no name')
    expect(overlayView(st({ phase: 'confirm', action: closeNotepad, targetWindow: 'X' }), opts).goesTo).toBeNull()
  })

  it('says when Claude worked out the action', () => {
    const v = overlayView(st({ phase: 'confirm', action: { ...typeHello, by: 'claude', needsYes: true } }), opts)
    expect(v.decision?.note).toMatch(/Claude/)
  })

  it('always shows a video with the synthetic label while a synthetic clip plays', () => {
    for (const phase of ALL) {
      for (const listening of [true, false]) {
        const v = overlayView(st({ phase, listening, source: 'clip', synthetic: true }), opts)
        expect(v.video, `${phase} ${listening}`).not.toBe('none')
        expect(v.videoLabel).toBe('Synthetic test clip')
      }
    }
  })

  it('labels a video file and never mirrors it', () => {
    const v = overlayView(st({ phase: 'ready', listening: true, source: 'clip', synthetic: false }), opts)
    expect(v.videoLabel).toBe('Video file, not the camera')
    expect(v.mirrorCamera).toBe(false)
    expect(overlayView(st({ phase: 'ready', listening: true }), opts).mirrorCamera).toBe(true)
  })

  it('gives the avatar the large area while it signs', () => {
    expect(overlayView(st({ phase: 'confirm', listening: true, avatarSigning: true, action: closeNotepad }), opts).video).toBe('avatar')
    expect(overlayView(st({ phase: 'confirm', listening: true, avatarSigning: true, action: closeNotepad }), { ...opts, avatarOn: false }).video).toBe('camera')
    expect(overlayView(st({ phase: 'review', listening: true, action: closeNotepad }), opts).video).toBe('avatar')
    expect(overlayView(st({ phase: 'review', listening: false, action: closeNotepad }), opts).video).toBe('none')
    expect(overlayView(st({ phase: 'ready', listening: true }), opts).video).toBe('camera')
  })

  it('shows start and end sentence buttons when hands-free is off, or in upload mode', () => {
    expect(overlayView(st({ phase: 'ready', listening: true }), opts).sentenceButton).toBeNull()
    expect(overlayView(st({ phase: 'ready', listening: true }), { ...opts, handsFree: false }).sentenceButton).toBe('start')
    expect(overlayView(st({ phase: 'signing', listening: true }), { ...opts, handsFree: false }).sentenceButton).toBe('end')
    expect(overlayView(st({ phase: 'ready', listening: true, mode: 'upload' }), opts).sentenceButton).toBe('start')
  })

  it('in practice mode points to the access code and hides Start listening', () => {
    const v = overlayView(st({ phase: 'idle', mode: 'practice' }), opts)
    expect(v.needsAccessCode).toBe(true)
    expect(v.showStart).toBe(false)
    expect(v.heading).toMatch(/access code/)
  })

  it('keeps the message from done in ready and idle', () => {
    expect(overlayView(st({ phase: 'ready', listening: true, message: 'Opened Chrome.' }), opts).message).toBe('Opened Chrome.')
    expect(overlayView(st({ phase: 'idle', message: 'Opened Chrome.' }), opts).message).toBe('Opened Chrome.')
  })

  it('puts the unclear reason in the heading, with editable words', () => {
    const v = overlayView(st({ phase: 'unclear', listening: true, transcript: { ...final, text: 'open photoshop' }, message: 'I could not find an app called Photoshop.' }), opts)
    expect(v.heading).toBe('I could not find an app called Photoshop.')
    expect(v.words?.editable).toBe(true)
    expect(v.showExamples).toBe(true)
  })

  it('names the fix for a failure', () => {
    expect(overlayView(st({ phase: 'failed', fix: 'retry', message: 'The connection dropped.' }), opts).fix).toEqual({ kind: 'retry', label: 'Try again' })
    expect(overlayView(st({ phase: 'failed', fix: null }), opts).fix).toBeNull()
  })

  it('announces "Reading your answer" instead of the action while the user signs an answer', () => {
    const v = overlayView(st({ phase: 'review', listening: true, action: typeHello, message: 'Reading your answer' }), opts)
    expect(v.announce).toBe('Reading your answer.')
    expect(v.message).toBe('Reading your answer')
  })
})

describe('yesWords', () => {
  it('says what Yes does in a few words', () => {
    expect(yesWords({ type: 'close_window', target: 'Notepad' })).toBe('Yes, close it')
    expect(yesWords({ type: 'type_text', text: 'hello' })).toBe('Yes, type it')
    expect(yesWords({ type: 'web_search', query: 'pizza' })).toBe('Yes, search')
    expect(yesWords({ type: 'press_key', key: 'paste' })).toBe('Yes, paste')
    expect(yesWords({ type: 'press_key', key: 'enter' })).toBe('Yes, press it')
  })
})

describe('countdown', () => {
  it('counts whole seconds down and fills the bar', () => {
    expect(countdown(null, 0, 5)).toBeNull()
    expect(countdown(5000, 0, 5)).toEqual({ secondsLeft: 5, fraction: 1 })
    expect(countdown(5000, 2600, 5)).toEqual({ secondsLeft: 3, fraction: 0.48 })
    expect(countdown(5000, 9000, 5)).toEqual({ secondsLeft: 0, fraction: 0 })
  })
})
