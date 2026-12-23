import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Switch } from '@astryxdesign/core/Switch'
import { Text } from '@astryxdesign/core/Text'
import { TextInput } from '@astryxdesign/core/TextInput'
import { useEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { yesWords } from '@app/viewModel'
import { useCamera } from '../camera/useCamera'
import { clipFor } from '../data/clips'
import { Bar, type BarView } from '../desktop/Bar'
import { Stage, WindowFrame } from '../desktop/Stage'
import { lineOf } from '../desktop/Trace'
import { motionOn } from '../motion'
import type { Win } from '../sim/desktop'
import { FRESH, reading, step, wordsOf, type Session } from '../sim/session'

export interface Asked {
  sentence: string
  /** Counts up, so the same sentence can be asked twice. */
  times: number
}
const QUICK = ['Close Notepad', "Don't close Notepad", 'Type meet me at noon', 'Search for the weather in Boston', 'Write an email to Sam about lunch', 'My sister is visiting next week']

function viewOf(s: Session, held: number): BarView {
  if (s.offer) {
    const { action, question, warnings, left, needsYes } = s.offer
    return { kind: 'question', words: s.sentence.toLowerCase(), question, warnings, left, sure: needsYes, yes: yesWords(action), held }
  }
  if (s.result) return { kind: 'result', ...s.result, undo: s.result.ok && s.desktop.before !== null }
  if (reading(s)) return { kind: 'listening', words: wordsOf(s.sentence.toLowerCase()), shown: s.shown }
  return { kind: 'idle', text: 'Sign a command.', small: 'Pick a sentence, or type one.' }
}

/** Keeps a window on screen for a moment after it closed, so it can leave. */
function useLeaving(windows: Win[]): { win: Win; leaving: boolean }[] {
  const [gone, setGone] = useState<Win[]>([])
  const last = useRef(windows)
  useEffect(() => {
    const left = last.current.filter((w) => !windows.some((x) => x.app === w.app))
    last.current = windows
    if (!left.length || !motionOn()) return
    setGone(left)
    const t = setTimeout(() => setGone([]), 260)
    return () => clearTimeout(t)
  }, [windows])
  return [...windows.map((win) => ({ win, leaving: false })), ...gone.filter((g) => !windows.some((w) => w.app === g.app)).map((win) => ({ win, leaving: true }))]
}

export function Try({ asked, section }: { asked: Asked | null; section: RefObject<HTMLElement | null> }) {
  const [s, send] = useReducer(step, FRESH)
  const [typed, setTyped] = useState('')
  const [seen, setSeen] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const camera = useCamera((yes) => answer(yes))
  const clip = clipFor(s.sentence)

  const focusStage = () => stage.current?.focus({ preventScroll: true })
  const sign = (sentence: string) => {
    send({ type: 'sign', sentence, atOnce: !motionOn() })
    stage.current?.scrollIntoView({ block: 'nearest', behavior: motionOn() ? 'smooth' : 'auto' })
  }
  // The button that was pressed goes away, so the focus moves to the desktop instead of getting lost.
  const answer = (yes: boolean) => {
    if (stage.current?.contains(document.activeElement)) focusStage()
    send({ type: 'answer', yes })
  }

  useEffect(() => {
    if (!asked) return
    sign(asked.sentence)
    focusStage()
  }, [asked])

  const busy = reading(s)
  useEffect(() => {
    if (!busy) return
    // The words arrive over the length of the clip.
    const every = Math.max(240, ((clip?.length ?? 0) * 1000) / (wordsOf(s.sentence).length + 1))
    const t = setInterval(() => send({ type: 'word' }), every)
    return () => clearInterval(t)
  }, [busy, s.sentence])

  // Nothing runs by itself while the desktop is out of sight.
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.25 })
    watch.observe(stage.current!)
    return () => watch.disconnect()
  }, [])
  const counting = seen && s.offer !== null && s.offer.left !== null
  useEffect(() => {
    if (!counting) return
    const t = setInterval(() => send({ type: 'second' }), 1000)
    return () => clearInterval(t)
  }, [counting])

  // Someone who is answering is not overtaken by the timer.
  const answering = camera.thumb.answer !== null
  useEffect(() => {
    if (answering) send({ type: 'hold' })
  }, [answering])

  const view = viewOf(s, camera.thumb.answer === 'up' ? camera.thumb.progress : 0)
  const windows = useLeaving(s.desktop.bare ? [] : s.desktop.windows)
  const news = s.offer ? `Your words: ${s.sentence}. ${s.offer.question} ${s.offer.warnings.join(' ')} ${s.offer.left === null ? 'Choose Yes or No.' : 'Runs by itself in 5 seconds.'}` : (s.result?.message ?? '')

  return (
    <section ref={section} id="try" className="wrap try" aria-labelledby="try-title">
      <div className="try-text">
        <Heading level={2} id="try-title">
          Now you drive
        </Heading>
        <Text as="p" type="large" color="secondary">
          Pick what to sign. The desktop is pretend, but the rules that read each sentence are the app’s own code.
        </Text>
        <ul className="chips" aria-label="Sentences to sign">
          {QUICK.map((q) => (
            <li key={q}>
              <button type="button" className="chip" aria-pressed={s.sentence === q} onClick={() => sign(q)}>
                {q}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="type"
          onSubmit={(e) => {
            e.preventDefault()
            if (typed.trim()) sign(typed)
            setTyped('')
          }}
        >
          <TextInput ref={input} label="Or type a command" value={typed} onChange={setTyped} placeholder="Open the calculator…" htmlName="command" autoComplete="off" enterKeyHint="go" />
          <Button type="submit" label="Send" />
        </form>
        <Switch label="Always wait for my Yes" value={s.alwaysAsk} onChange={(on) => send({ type: 'alwaysAsk', on })} />
        <div className="camera">
          {camera.state === 'on' ? (
            <Button label="Turn the camera off" onClick={camera.stop} />
          ) : (
            <Button label="Answer with your own thumb" isLoading={camera.state === 'loading'} onClick={camera.start} />
          )}
          <Text as="p" type="supporting" color="secondary">
            {camera.state === 'refused'
              ? 'The browser did not open a camera. Allow it in the address bar, then try again.'
              : camera.state === 'failed'
                ? 'The hand tracker did not load. Reload the page to try again.'
                : camera.state === 'on'
                  ? 'Hold a thumb up for Yes, or down for No, for one second. This page finds your hand. It does not read signs.'
                  : 'Turns your camera on and loads a 22\u00a0MB hand tracker. The picture stays in this browser. It finds your hand and does not read signs.'}
          </Text>
        </div>
      </div>
      <div className="try-stage">
        <div
          ref={stage}
          tabIndex={-1}
          className="stage-focus"
          onKeyDown={(e) => {
            if (e.key === 'Escape' && s.offer) answer(false)
          }}
        >
          <Stage label="Pretend Windows desktop" open={s.desktop.windows.map((w) => w.app)}>
            {windows.map(({ win, leaving }, i) => (
              <WindowFrame key={win.app} win={win} leaving={leaving} order={i + 1} onClose={() => (focusStage(), send({ type: 'close', window: win.title }))} />
            ))}
            <Bar
              view={view}
              clip={clip}
              camera={camera.stream && <Mirror stream={camera.stream} trail={camera.trail} />}
              onYes={() => answer(true)}
              onNo={() => answer(false)}
              onType={() => input.current?.focus()}
              onStop={() => (focusStage(), send({ type: 'stop' }))}
              thumbs={camera.state === 'on'}
              onStopTimer={() => (focusStage(), send({ type: 'hold' }))}
              onChangeWords={() => {
                send({ type: 'hold' })
                setTyped(s.sentence)
                input.current?.focus()
              }}
              onUndo={() => (focusStage(), send({ type: 'undo' }))}
            />
          </Stage>
        </div>
        <p className="clip-label">A simulation. The clips are synthetic and made with an avatar. The words are played back, not read from the clip.</p>
        <p role="status" className="sr-only">
          {news}
        </p>
      </div>
    </section>
  )
}

/** The visitor's own picture, mirrored, with the orange line on it. */
function Mirror({ stream, trail }: { stream: MediaStream; trail: number[][] }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    video.current!.srcObject = stream
  }, [stream])
  return (
    <span className="clip mirror">
      <video ref={video} autoPlay muted playsInline tabIndex={-1} aria-hidden="true" />
      <svg className="trace" viewBox="0 0 70 40" aria-hidden="true" focusable="false">
        <path d={lineOf(trail)} />
      </svg>
    </span>
  )
}
