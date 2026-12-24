import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { AppState } from '@shared/state'
import type { Settings } from '@shared/settings'
import { overlayView } from '../lib/viewModel'
import { AccessCode } from './AccessCode'
import { BarDemo } from './BarDemo'
import { PracticeStage, PracticeSteps, usePractice } from './Practice'
import { HotkeyRecorder, Keys } from './HotkeyRecorder'
import { TestClips } from './TestClips'
import type { SaveFn } from './Panel'

const STEPS = ['Sign to use your computer', 'Practice with your hands', 'Add your access code', 'Start from any app', 'Try one command'] as const

function WhatItDoes() {
  return (
    <div className="stack">
      <p>
        Sign a command in ASL, like "open Notepad". SignOS shows the words it read and what it will do. Then it does it,
        or waits for your Yes.
      </p>
      <ul className="spaced">
        <li>Sign reading makes mistakes. Check the words, and click one to change it.</li>
        <li>Typing, pasting, closing a window, pressing Enter and saving always ask first. SignOS never sends an email for you.</li>
        <li>
          While SignOS listens, your camera video goes to Sign-Speak, which reads the signs. Some sentences go to Claude,
          an AI from Anthropic, as words only. You can turn Claude off in settings.
        </li>
        <li>SignOS learns how you sign when you say Yes. It keeps how your hands moved on this PC only, as points and not as video.</li>
      </ul>
    </div>
  )
}

function TryCommand({ state, settings }: { state: AppState; settings: Settings }) {
  const [text, setText] = useState('open Notepad')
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
      <p>Watch the SignOS bar at the bottom of your screen after each one. It shows the words and what it will do.</p>
      <form className="field" onSubmit={submit}>
        <label htmlFor={`${id}-cmd`}>Type a command</label>
        <div className="type-row">
          <input
            id={`${id}-cmd`}
            type="text"
            value={text}
            autoComplete="off"
            onChange={(e) => setText(e.target.value)}
          />
          <button type="submit">Try it</button>
        </div>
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

  const teach = async () => {
    await save({ onboardingDone: true })
    location.hash = '#/signs'
  }

  const practice = usePractice(settings.cameraId, step === 1)
  const last = step === STEPS.length - 1

  return (
    <div className="onboarding">
      <div className="onboarding-stage">
        {step === 1 ? (
          <PracticeStage practice={practice} />
        ) : step === 3 ? (
          <Keys accelerator={settings.hotkey} />
        ) : (
          <BarDemo />
        )}
      </div>
      <div className="onboarding-step" key={step}>
        <p className="muted">
          Step {step + 1} of {STEPS.length}
        </p>
        <h2 ref={headingRef} tabIndex={-1}>
          {STEPS[step]}
        </h2>

        {step === 0 && <WhatItDoes />}
        {step === 1 && <PracticeSteps practice={practice} />}
        {step === 2 && <AccessCode />}
        {step === 3 && (
          <div className="stack">
            <p>Press these keys in any app to start or stop listening.</p>
            <HotkeyRecorder value={settings.hotkey} onChange={(hotkey) => save({ hotkey })} />
          </div>
        )}
        {step === 4 && <TryCommand state={state} settings={settings} />}

      <div className="row onboarding-nav">
        {last ? (
          <>
            <button type="button" className="primary" onClick={() => void finish()}>
              Finish setup
            </button>
            <button type="button" onClick={() => void teach()}>
              Teach SignOS how I sign
            </button>
          </>
        ) : (
          // These two steps have a main button of their own.
          <button type="button" className={step === 1 || step === 2 ? undefined : 'primary'} onClick={() => setStep((s) => s + 1)}>
            Next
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
    </div>
  )
}
