import { useEffect, useReducer, useRef, useState, type ReactNode, type RefObject } from 'react'
import { yesWords } from '@app/viewModel'
import { clipFor } from '../data/clips'
import { motionOn } from '../motion'
import type { Win } from '../sim/desktop'
import { FRESH, heardOf, reading, step, wordsOf, type Event, type Session } from '../sim/session'
import { useSeen } from '../thread/World'
import { Bar, type BarActions, type BarView } from './Bar'
import { Stage, WindowFrame } from './Stage'

/** The pretend computer: a desktop, its windows and the bar. It reads sentences with the app's own rules. */

export interface Pc {
  s: Session
  send: (e: Event) => void
  /** `heard` is the wrong reading, for a sentence that SignOS knows by its movement. */
  sign: (sentence: string, heard?: string) => void
  answer: (yes: boolean) => void
  box: RefObject<HTMLDivElement | null>
}

function viewOf(s: Session): BarView {
  if (s.offer) {
    const { action, question, warnings, left, needsYes } = s.offer
    return { kind: 'question', words: s.sentence.toLowerCase(), heard: s.heard, question, warnings, left, sure: needsYes, yes: yesWords(action) }
  }
  if (s.result) return { kind: 'result', ...s.result, undo: s.result.ok && s.desktop.before !== null }
  if (reading(s)) return { kind: 'listening', words: wordsOf(heardOf(s).toLowerCase()), shown: s.shown }
  return { kind: 'idle', text: 'Sign a command.', small: 'Pick a sentence.' }
}

/** Always the same list, so nothing sees a change while the windows are hidden. */
const NONE: Win[] = []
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

export function usePc(): Pc {
  const [s, send] = useReducer(step, FRESH)
  const box = useRef<HTMLDivElement>(null)
  const seen = useSeen(box, 0.25)
  const clip = clipFor(s.sentence)

  const busy = reading(s) && seen
  useEffect(() => {
    if (!busy) return
    // The words arrive over the length of the clip.
    const every = Math.max(240, Math.min(620, ((clip?.length ?? 0) * 1000) / (wordsOf(heardOf(s)).length + 1)))
    const t = setInterval(() => send({ type: 'word' }), every)
    return () => clearInterval(t)
  }, [busy, s.sentence])

  // Nothing runs by itself while the desktop is out of sight.
  const counting = seen && s.offer !== null && s.offer.left !== null
  useEffect(() => {
    if (!counting) return
    const t = setInterval(() => send({ type: 'second' }), 1000)
    return () => clearInterval(t)
  }, [counting])

  return {
    s,
    send,
    box,
    sign: (sentence, heard) => send({ type: 'sign', sentence, heard, atOnce: !motionOn() }),
    // The button that was pressed goes away, so the focus moves to the desktop instead of getting lost.
    answer: (yes) => {
      if (box.current?.contains(document.activeElement)) box.current.focus({ preventScroll: true })
      send({ type: 'answer', yes })
    }
  }
}

export function PcStage({ pc, label, children, onType, onChangeWords, around }: { pc: Pc; label: string; children?: ReactNode; around?: (bar: ReactNode) => ReactNode } & Pick<BarActions, 'onType' | 'onChangeWords'>) {
  const { s, send, answer, box } = pc
  const windows = useLeaving(s.desktop.bare ? NONE : s.desktop.windows)
  const focus = () => box.current?.focus({ preventScroll: true })
  const news = s.offer ? `${s.heard === null ? `Your words: ${s.sentence}.` : `Your signing: ${s.sentence}. Sign-Speak read “${s.heard}”.`} ${s.offer.question} ${s.offer.warnings.join(' ')} ${s.offer.left === null ? 'Choose Yes or No.' : 'Runs by itself in 5 seconds.'}` : (s.result?.message ?? '')
  const bar = (
    <Bar
      view={viewOf(s)}
      clip={clipFor(s.sentence)}
      onYes={() => answer(true)}
      onNo={() => answer(false)}
      onType={onType}
      onStop={() => (focus(), send({ type: 'stop' }))}
      onStopTimer={() => (focus(), send({ type: 'hold' }))}
      onChangeWords={onChangeWords && (() => (send({ type: 'hold' }), onChangeWords()))}
      onUndo={() => (focus(), send({ type: 'undo' }))}
    />
  )
  return (
    <div
      ref={box}
      tabIndex={-1}
      className="pc"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && s.offer) answer(false)
      }}
    >
      <Stage label={label} open={s.desktop.windows.map((w) => w.app)}>
        {windows.map(({ win, leaving }, i) => (
          <WindowFrame key={win.app} win={win} leaving={leaving} order={i + 1} onClose={() => (focus(), send({ type: 'close', window: win.title }))} />
        ))}
        {around ? around(bar) : bar}
      </Stage>
      {children}
      <p role="status" className="sr-only">
        {news}
      </p>
    </div>
  )
}
