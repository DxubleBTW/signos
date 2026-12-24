import type { Moves } from '@engine/moves'
import { useEffect, useRef, useState } from 'react'
import { yesWords } from '@app/viewModel'
import { describeAction } from '@engine/describe'
import { assess } from '@engine/safety'
import { Bar } from '../desktop/Bar'
import { motionOn } from '../motion'
import { run, START } from '../sim/desktop'
import { clamp, mix, onFrame, smooth } from '../thread/frame'
import { color, drawHand, drawLine, POINTING, sharpen } from '../thread/hand'
import { trace, type Point } from '../thread/shape'
import { evenly, movesOfLine, OTHER, sameMove, SIGNED } from './moves'

/** Draw a line once and it stands for a command. Draw it again and the app's own comparison knows it, or does not. */

const ACTION = { type: 'press_key', key: 'show_desktop' } as const
const { question } = describeAction(ACTION, null)
const { warnings } = assess(ACTION, { by: 'moves', targetWindow: null })
type Step = 'empty' | 'short' | 'learned' | 'known' | 'other' | 'yes' | 'no'
const SAYS: Record<Step, string> = {
  empty: 'Draw any line on the pad. It stands for the movement of your hands.',
  short: 'That line is too short to know again. Draw a longer one.',
  learned: 'Learned. The blue line now means “show the desktop”. Draw it again, anywhere on the pad.',
  known: 'It knew the movement, so it asks.',
  other: 'That is a different movement, so nothing happens. Follow the blue line.',
  yes: 'It only ran after your Yes.',
  no: 'You said No, so nothing ran.'
}

export function Teach() {
  const paper = useRef<HTMLCanvasElement>(null)
  const pad = useRef<ReturnType<typeof createPad>>(null)
  const box = useRef<HTMLDivElement>(null)
  const [step, setStep] = useState<Step>('empty')
  useEffect(() => {
    const mine = (pad.current = createPad(paper.current!, setStep))
    return mine.end
  }, [])
  const say = (yes: boolean) => {
    box.current!.focus({ preventScroll: true })
    setStep(yes ? 'yes' : 'no')
  }
  const taught = step !== 'empty' && !(step === 'short' && !pad.current?.taught())
  return (
    <div className="teach">
      <div className="pad">
        <canvas ref={paper} role="img" aria-label="A pad to draw a line on" />
        <p aria-hidden="true">Draw here</p>
      </div>
      <div className="teach-side">
        <h3>Teach it once. It knows the movement again.</h3>
        <p role="status">{SAYS[step]}</p>
        <div className="filters">
          <button type="button" className="filter" onClick={() => pad.current!.play(SIGNED)}>
            {taught ? 'Draw it again for me' : 'Draw one for me'}
          </button>
          {taught && (
            <>
              <button type="button" className="filter" onClick={() => pad.current!.play(OTHER)}>
                Draw something else
              </button>
              <button type="button" className="filter" onClick={() => (box.current!.focus({ preventScroll: true }), pad.current!.forget())}>
                Forget it
              </button>
            </>
          )}
        </div>
        <div ref={box} tabIndex={-1} className="misread-bar" role="group" aria-label="What SignOS does" onKeyDown={(e) => e.key === 'Escape' && step === 'known' && say(false)}>
          {step === 'known' ? (
            <Bar clip={null} view={{ kind: 'question', words: 'show the desktop', heard: '', question, warnings, left: null, sure: true, yes: yesWords(ACTION) }} onYes={() => say(true)} onNo={() => say(false)} />
          ) : (
            <Bar
              clip={null}
              view={
                step === 'yes'
                  ? { kind: 'result', ok: true, message: run(START, ACTION).message }
                  : step === 'no'
                    ? { kind: 'result', ok: true, message: 'Dropped. Nothing ran.' }
                    : { kind: 'idle', text: taught ? 'Ready.' : 'Nothing taught yet.', small: taught ? 'It knows one movement.' : 'It waits for your line.' }
              }
            />
          )}
        </div>
        <p className="soft">SignOS does this with your hands. It keeps the movement as points on your PC, never as video. Here, the same code compares your lines.</p>
      </div>
    </div>
  )
}

function createPad(paper: HTMLCanvasElement, tell: (s: Step) => void) {
  const ctx = paper.getContext('2d')!
  let { w, h } = sharpen(paper)
  const size = () => Math.min(w, h)
  let line: Point[] = []
  let known: { line: Point[]; moves: Moves } | null = null
  /** How far the blue line has gone to the new line, and where that is. */
  let meet = { t: 0, x: 0, y: 0, stay: false }
  let tip: Point | null = null
  let stop = (): void => undefined
  let plays = 0

  const draw = () => {
    paper.parentElement!.toggleAttribute('data-busy', line.length > 0 || known !== null)
    ctx.clearRect(0, 0, w, h)
    if (known) {
      const [x, y] = [meet.x * smooth(meet.t), meet.y * smooth(meet.t)]
      ctx.strokeStyle = color('blue')
      ctx.lineWidth = clamp(size() * 0.11, 26, 46)
      ctx.lineCap = ctx.lineJoin = 'round'
      ctx.beginPath()
      trace(ctx, known.line.map((p) => ({ x: p.x + x, y: p.y + y })))
      ctx.stroke()
    }
    if (line.length > 1) drawLine(ctx, () => (ctx.beginPath(), trace(ctx, line)), 8, color('trace'), color('panel'))
    if (tip) {
      const k = clamp(size() * 0.17, 44, 76)
      drawHand(ctx, POINTING.map((p) => ({ x: tip!.x + p.x * k, y: tip!.y + p.y * k })), { fill: color('blue'), edge: color('panel'), dots: color('trace'), thick: k * 0.3 })
    }
  }
  /** Calls `each` with 0 to 1 over the time, then `after`. Without motion it goes straight to the end. */
  const over = (seconds: number, each: (t: number) => void, after: () => void = () => undefined) => {
    stop()
    if (!motionOn()) return each(1), draw(), after()
    let t = 0
    stop = onFrame((_, dt) => {
      t = Math.min(1, t + dt / seconds)
      each(t)
      draw()
      if (t < 1) return
      stop()
      after()
    })
  }
  const done = () => {
    tip = null
    const moves = movesOfLine(line, size())
    if (!moves) {
      draw()
      return tell('short')
    }
    if (!known) {
      known = { line: evenly(line), moves }
      meet = { t: 0, x: 0, y: 0, stay: true }
      line = []
      draw()
      return tell('learned')
    }
    const same = sameMove(moves, known.moves)
    // The blue line goes over to the new one, and comes back when it does not fit.
    const mid = (l: Point[], of: 'x' | 'y') => l.map((p) => p[of]).sort((a, b) => a - b)[l.length >> 1]!
    const now = evenly(line)
    meet = { t: 0, x: mid(now, 'x') - mid(known.line, 'x'), y: mid(now, 'y') - mid(known.line, 'y'), stay: same }
    over(same ? 0.5 : 0.8, (t) => (meet.t = same ? t : t < 0.5 ? t * 1.4 : (1 - t) * 1.4), () => tell(same ? 'known' : 'other'))
  }
  const begin = () => {
    stop()
    line = []
    meet = { ...meet, t: 0 }
  }

  const spot = (e: PointerEvent): Point => {
    const r = paper.getBoundingClientRect()
    return { x: clamp(e.clientX - r.left, 0, w), y: clamp(e.clientY - r.top, 0, h) }
  }
  let finger: number | null = null
  const down = (e: PointerEvent) => {
    if (e.button || finger !== null) return
    finger = e.pointerId
    paper.setPointerCapture(finger)
    begin()
    line.push((tip = spot(e)))
    draw()
  }
  const move = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    tip = spot(e)
    const last = line.at(-1)!
    if (Math.hypot(tip.x - last.x, tip.y - last.y) > 3) line.push(tip)
    draw()
  }
  const up = (e: PointerEvent) => {
    if (e.pointerId !== finger) return
    finger = null
    done()
  }
  paper.addEventListener('pointerdown', down)
  paper.addEventListener('pointermove', move)
  paper.addEventListener('pointerup', up)
  paper.addEventListener('pointercancel', up)
  const watch = new ResizeObserver(() => {
    const [was, tall] = [w, h]
    ;({ w, h } = sharpen(paper))
    // A line that was taught on another size of pad would no longer compare fairly.
    if (known && (Math.abs(was - w) > 1 || Math.abs(tall - h) > 1)) forget()
    draw()
  })
  watch.observe(paper)

  const forget = () => {
    begin()
    known = null
    tip = null
    draw()
    tell('empty')
  }
  return {
    taught: () => known !== null,
    forget,
    /** Draws a line of the avatar's fingertip, each time in another place. */
    play(shape: Point[]) {
      if (finger !== null) return
      begin()
      const n = plays++ % 3
      const s = size() * [0.6, 0.56, 0.64][n]!
      const [x, y] = [w * [0.42, 0.56, 0.48][n]!, h * [0.42, 0.4, 0.44][n]!]
      const all = shape.map((p) => ({ x: x + p.x * s, y: y + p.y * s }))
      over(
        1.1,
        (t) => {
          const at = t * (all.length - 1)
          const [a, b] = [all[Math.floor(at)]!, all[Math.ceil(at)]!]
          tip = { x: mix(a.x, b.x, at % 1), y: mix(a.y, b.y, at % 1) }
          line = [...all.slice(0, Math.floor(at) + 1), tip]
        },
        done
      )
    },
    end() {
      stop()
      watch.disconnect()
      paper.removeEventListener('pointerdown', down)
      paper.removeEventListener('pointermove', move)
      paper.removeEventListener('pointerup', up)
      paper.removeEventListener('pointercancel', up)
    }
  }
}
