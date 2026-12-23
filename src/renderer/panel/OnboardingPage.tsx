import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { AppState } from '@shared/state'
import type { Settings } from '@shared/settings'
import { formatAccelerator } from '../lib/hotkey'
import { overlayView } from '../lib/viewModel'
import { AccessCode } from './AccessCode'
import { CameraCheck } from './Camera'
import { HotkeyRecorder } from './HotkeyRecorder'
import { TestClips } from './TestClips'
import type { SaveFn } from './Panel'

const STEPS = ['What SignOS does', 'Your access code', 'Check your camera', 'Your shortcut key', 'Try one command'] as const

function WhatItDoes() {
  return (
    <div className="stack">
      <p>SignOS lets you use your computer by signing in ASL.</p>
      <p>
        Sign a command, like "open Chrome". SignOS shows the words it read and what it will do. Then it does it, or waits
        for your Yes.
      </p>
      <h3>Good to know</h3>
      <ul className="spaced">
        <li>Sign recognition makes mistakes. Check the words before you say yes. You can change them.</li>
        <li>Nothing risky runs without your Yes. Closing a window, pressing Enter and saving always ask first.</li>
        <li>Your camera video goes to Sign-Speak, which reads the signs.</li>
        <li>
          If the built-in rules do not know a sentence, SignOS sends the words to Claude, an AI from Anthropic. It does
          not send the video. You can turn this off in settings.
        </li>
        <li>
          SignOS can do a short list of things: open apps, websites and files, search the web, type, switch and close
          windows, change the volume, press common keys and start email drafts. It never sends an email for you.
        </li>
      </ul>
    </div>
  )
}

function TryCommand({ state, settings }: { state: AppState; settings: Settings }) {
  const [text, setText] = useState('')
  const [tried, setTried] = useState(false)
  const id = useId()
  const view = overlayView(state, {
    handsFree: settings.handsFree,
    avatarOn: settings.avatarOn,
    hotkey: settings.hotkey,
    autoRunSeconds: settings.autoRunSeconds
  })

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.trim()
    if (!clean) return
    setTried(true)
    void window.signos.submitText(clean)
  }

  return (
    <div className="stack">
      <p>Type a command, or play a sample clip. Then look at the SignOS window. It shows the words and what it will do.</p>
      <form className="field" onSubmit={submit}>
        <label htmlFor={`${id}-cmd`}>Type a command</label>
        <div className="type-row">
          <input
            id={`${id}-cmd`}
            type="text"
            value={text}
            placeholder="open Notepad"
            autoComplete="off"
            aria-describedby={`${id}-cmd-hint`}
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit">Submit</button>
        </div>
        <p id={`${id}-cmd-hint`} className="hint">
          For example: open Notepad.
        </p>
      </form>
      {tried && (
        <div className="try-result" role="status">
          <p>
            <strong>SignOS now says:</strong> {view.heading}
          </p>
          {view.words?.final && <p>Your words: "{view.words.text}"</p>}
        </div>
      )}
      <h3>Or play a sample clip</h3>
      <TestClips compact />
    </div>
  )
}

export function OnboardingPage({ state, settings, save }: { state: AppState; settings: Settings; save: SaveFn }) {
  const [step, setStep] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)

  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  const finish = async () => {
    await save({ onboardingDone: true })
    await window.signos.closePanel()
  }

  const last = step === STEPS.length - 1

  return (
    <div className="onboarding stack">
      <p className="muted">
        Step {step + 1} of {STEPS.length}
      </p>
      <h2 ref={headingRef} tabIndex={-1}>
        {STEPS[step]}
      </h2>

      {step === 0 && <WhatItDoes />}
      {step === 1 && (
        <div className="stack">
          <p>SignOS needs an access code to read signs. Without one, you can still type commands.</p>
          <AccessCode />
        </div>
      )}
      {step === 2 && (
        <div className="stack">
          <p>Sign-Speak reads signs best when it can see your hands and face clearly.</p>
          <CameraCheck cameraId={settings.cameraId} />
        </div>
      )}
      {step === 3 && (
        <div className="stack">
          <p>
            Press {formatAccelerator(settings.hotkey)} in any app to start or stop listening. You can change it here or
            later in settings.
          </p>
          <HotkeyRecorder value={settings.hotkey} onChange={(hotkey) => save({ hotkey })} />
        </div>
      )}
      {step === 4 && <TryCommand state={state} settings={settings} />}

      <hr />
      <div className="row onboarding-nav">
        {last ? (
          <button type="button" className="primary" onClick={() => void finish()}>
            Finish setup
          </button>
        ) : (
          <button type="button" className="primary" onClick={() => setStep((s) => s + 1)}>
            Next: {STEPS[step + 1]}
          </button>
        )}
        {step > 0 && (
          <button type="button" onClick={() => setStep((s) => s - 1)}>
            Back
          </button>
        )}
        {!last && (
          <button type="button" className="link" onClick={() => void finish()}>
            Skip setup
          </button>
        )}
      </div>
    </div>
  )
}
