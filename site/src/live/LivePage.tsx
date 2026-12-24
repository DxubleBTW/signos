import { Button } from '@astryxdesign/core/Button'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useEffect, useRef, useState } from 'react'
import { countdown, overlayView } from '@app/viewModel'
import { defaultSettings } from '@shared/settings'
import { initialState, type AppState } from '@shared/state'
import { Bar, type BarView } from '../desktop/Bar'
import { Stage, WindowFrame } from '../desktop/Stage'
import { Shell } from '../Shell'
import { START } from '../sim/desktop'
import { wordsOf } from '../sim/session'
import type { Engine, Live } from './engine'
import { Avatar, Picture } from './Picture'

/** The live test: the app's own reading, rules and questions, over a pretend desktop. */

const CLIPS = [
  ['open-notepad', 'Open Notepad'],
  ['close-notepad', 'Close Notepad'],
  ['open-youtube', 'Open YouTube'],
  ['do-not-close', 'Don’t close Notepad'],
  ['not-a-command', 'My sister is visiting next week']
] as const
const FIRST: Live = { app: initialState, desktop: START, unlocked: false, problem: null }
const OPTIONS = { handsFree: defaultSettings.handsFree, avatarOn: defaultSettings.avatarOn, hotkey: defaultSettings.hotkey, autoRunSeconds: defaultSettings.autoRunSeconds }

function barOf(app: AppState, now: number, held: number, problem: string | null): BarView {
  const view = overlayView(app, OPTIONS)
  if (view.decision) {
    const { question, warnings, yes, kind } = view.decision
    return { kind: 'question', words: app.transcript?.text ?? '', heard: app.transcript?.heard ?? null, question, warnings, left: countdown(app.autoRunAt, now, OPTIONS.autoRunSeconds)?.secondsLeft ?? null, sure: kind === 'confirm', yes, held, note: view.message }
  }
  // The reason stands beside the desktop, in words for a web page.
  if (app.phase === 'failed' && problem) return { kind: 'idle', text: 'Not listening.', small: 'The camera is off.' }
  switch (app.phase) {
    case 'signing':
    case 'finishing': {
      const words = wordsOf(app.transcript?.text ?? '')
      return { kind: 'listening', words, shown: words.length }
    }
    case 'done':
    case 'unclear':
    case 'failed':
      return { kind: 'result', ok: app.phase === 'done', message: view.heading, undo: app.phase === 'done' && app.canUndo, alike: app.phase === 'unclear' ? app.alike.map((s) => s.replace(/\.$/, '')) : [] }
    case 'idle':
      return { kind: 'idle', text: 'Not listening.', small: 'The camera is off.' }
    case 'ready':
      return { kind: 'idle', text: view.heading, small: view.message ?? 'For example: open Notepad.' }
    default:
      return { kind: 'idle', text: view.heading, small: view.detail ?? 'One moment.' }
  }
}

export function LivePage() {
  const [live, setLive] = useState<Live>(FIRST)
  const [engine, setEngine] = useState<Engine | null>(null)
  const [typed, setTyped] = useState('')
  const [wrong, setWrong] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(0)
  const [thumb, setThumb] = useState(0)
  const [command, setCommand] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLDivElement>(null)
  const { app, desktop, unlocked, problem } = live

  useEffect(() => {
    let mine: Engine | null = null
    let open = true
    void import('./engine').then(({ createLive }) => {
      if (!open) return
      mine = createLive(setLive)
      setEngine(mine)
      void mine.again()
    })
    return () => {
      open = false
      mine?.end()
    }
  }, [])

  const counting = app.autoRunAt !== null
  useEffect(() => {
    if (!counting) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 200)
    return () => clearInterval(t)
  }, [counting, app.autoRunAt])

  // A thumb that is held for a second answers. Every question starts a new count.
  const offer = app.phase === 'review' || app.phase === 'confirm' ? app.action?.id : undefined
  useEffect(() => {
    if (offer === undefined || !engine) return
    let off = (): void => undefined
    let open = true
    void Promise.all([import('@realtime/hands'), import('@realtime/thumb')]).then(([{ onHands, square }, { createHold, thumb: read }]) => {
      if (!open) return
      const hold = createHold()
      off = onHands(({ hands }) => {
        const h = hold(hands.map((p) => read(square(p))).find(Boolean) ?? null, performance.now())
        if (h.progress > 0) engine.hold()
        setThumb(h.answer === 'up' ? h.progress : 0)
        if (h.done) (h.answer === 'up' ? engine.yes : engine.no)()
      })
    })
    return () => {
      open = false
      off()
      setThumb(0)
    }
  }, [offer, engine])

  const focus = () => box.current?.focus({ preventScroll: true })
  const view = overlayView(app, OPTIONS)
  const answer = (yes: boolean) => {
    focus()
    if (yes) engine?.yes()
    else engine?.no()
  }
  const running = app.listening
  // A new part of the page takes the place of the one that was used, so the focus goes with it.
  const was = useRef(false)
  useEffect(() => {
    if (unlocked && !was.current && document.activeElement === document.body) next.current?.focus({ preventScroll: true })
    was.current = unlocked
  }, [unlocked])

  return (
    <Shell page="live">
      <div className="live" data-running={app.listening || undefined}>
        <div className="live-side">
          <h1 className="huge">Test it with your own signing.</h1>
          {!unlocked ? (
            <form
              className="live-code"
              onSubmit={(e) => {
                e.preventDefault()
                if (!engine) return
                setBusy(true)
                void engine.unlock(typed).then((bad) => {
                  setBusy(false)
                  setWrong(bad)
                  if (!bad) setTyped('')
                })
              }}
            >
              <TextInput
                type="password"
                label="Access code"
                description="The code is in the hackathon submission."
                value={typed}
                onChange={(v) => (setTyped(v), setWrong(null))}
                autoComplete="off"
                enterKeyHint="go"
                {...(wrong && { status: { type: 'error' as const, message: wrong } })}
              />
              <span className="invert">
                <Button type="submit" size="lg" label="Check the code" isLoading={busy} isDisabled={!engine} />
              </span>
            </form>
          ) : (
            <div ref={next} tabIndex={-1} className="live-ways">
              {problem && (
                <p role="alert" className="live-problem">
                  {problem}
                </p>
              )}
              {running ? (
                <>
                  <Picture app={app} />
                  <div className="live-row">
                    <span className="invert">
                      <Button size="lg" label="Stop" onClick={() => engine?.stop()} />
                    </span>
                    {view.sentenceButton && (
                      <Button size="lg" label={view.sentenceButton === 'start' ? 'Start sentence' : 'End sentence'} onClick={() => (view.sentenceButton === 'start' ? engine?.startSentence() : engine?.endSentence())} />
                    )}
                  </div>
                </>
              ) : (
                <span className="invert">
                  <Button size="lg" label="Start with my camera" onClick={() => void engine?.camera()} />
                </span>
              )}
              <fieldset className="live-clips">
                <legend>Do you not sign? Play a synthetic avatar clip.</legend>
                {CLIPS.map(([id, says]) => (
                  <button key={id} type="button" className="clip-button" onClick={() => void engine?.clip(id)}>
                    {says}
                  </button>
                ))}
              </fieldset>
              <button type="button" className="text-button" onClick={() => engine?.forget()}>
                Forget the code
              </button>
            </div>
          )}
        </div>
        <div className="live-main">
          <div
            ref={box}
            tabIndex={-1}
            className="pc live-pc"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && view.decision) answer(false)
            }}
          >
            <Stage label="Pretend desktop" open={desktop.windows.map((w) => w.app)}>
              {(desktop.bare ? [] : desktop.windows).map((win, i) => (
                <WindowFrame key={win.app} win={win} order={i + 1} onClose={() => (focus(), engine?.closeWindow(win.title))} />
              ))}
              <Bar
                view={barOf(app, now, thumb, problem)}
                clip={null}
                asker={running && app.mode === 'live' && <Avatar />}
                thumbs={running}
                onYes={() => answer(true)}
                onNo={() => answer(false)}
                onStop={() => engine?.stop()}
                onStopTimer={() => (focus(), engine?.hold())}
                onUndo={() => (focus(), engine?.undo())}
                onMeant={(s) => (focus(), engine?.meant(s))}
              />
            </Stage>
          </div>
          <ul className="live-facts">
            <li>Your video goes to Sign-Speak while the test runs. Sign-Speak reads the signs.</li>
            <li>Nothing on your computer changes. This desktop is pretend.</li>
            <li>No fluent signer has tested this. Expect wrong readings.</li>
            <li>The call ends when you leave, or after 3 minutes without signing.</li>
          </ul>
          {unlocked && (
            <form
              className="live-type"
              onSubmit={(e) => {
                e.preventDefault()
                if (command.trim()) engine?.type(command)
                setCommand('')
              }}
            >
              <TextInput label="Or type a command" value={command} onChange={setCommand} placeholder="Open the calculator" autoComplete="off" enterKeyHint="go" />
              <Button type="submit" label="Send" />
            </form>
          )}
          <p role="status" className="sr-only">
            {unlocked ? view.announce : ''}
          </p>
        </div>
      </div>
      <noscript>
        <p className="live-none">The live test needs JavaScript and a camera. The demo in the submission shows the same thing.</p>
      </noscript>
    </Shell>
  )
}
