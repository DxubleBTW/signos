import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState } from 'react'
import { yesWords } from '@app/viewModel'
import { clipFor } from '../data/clips'
import { Bar, type BarView } from '../desktop/Bar'
import { Stage, WindowFrame } from '../desktop/Stage'
import { DOWNLOAD_URL } from '../links'
import { useMotion } from '../motion'
import { LIST } from '../sim/desktop'

/** The first screen and the story are one scene: the desktop beside the headline grows until it fills the window. */

const CLIP = clipFor('Close Notepad')
const WORDS = ['close', 'notepad']
const STEPS = [
  ['Sign to your webcam', 'The bar waits at the bottom of the screen. Your own window stays where it was. The orange line follows your hand, so you can see that SignOS sees you.'],
  ['Your words show up while you sign', 'Put your hands down and the sentence is done. The final words came 2 seconds later. That is the median of 15 synthetic clips on a home connection.'],
  ['It asks before it closes anything', 'The bar grows into a card with one question. An avatar starts to sign the question about 2.5 seconds later. That is the median of 6.'],
  ['Hold a thumb up for one second', 'You can also sign yes or no, press the button, or use the keyboard. A thumb down means no, and then nothing runs.'],
  ['The window closes', 'The bar tells you what it did and gets out of the way.']
] as const
/** The part of the scroll in which the desktop grows. */
const GROW = 0.14

interface Moment {
  view: BarView
  open: boolean
}
const listening = (shown: number): Moment => ({ view: { kind: 'listening', words: WORDS, shown }, open: true })
const asking = (held: number): Moment => ({
  view: { kind: 'question', words: 'close notepad', question: 'Close Notepad?', warnings: ['Unsaved work in this window may be lost.'], left: null, sure: true, yes: yesWords({ type: 'close_window', target: 'Notepad' }), held },
  open: true
})
const CLOSED: Moment = { view: { kind: 'result', message: 'Closed Shopping list - Notepad.', ok: true }, open: false }

/** `part` goes from 0 to 1 inside a step. */
function momentOf(step: number, part: number): Moment {
  if (step === 1) return listening(0)
  if (step === 2) return listening(part < 0.3 ? 1 : 2)
  if (step === 3) return asking(0)
  if (step === 4) return asking(Math.min(1, Math.max(0, (part - 0.1) / 0.45)))
  return CLOSED
}
const LOOP: [number, Moment][] = [
  [1100, listening(0)],
  [900, listening(1)],
  [1300, listening(2)],
  [1900, asking(0)],
  [1150, asking(1)],
  [2300, CLOSED]
]

/** The question in the loop. */
const ASKS = 3

function Scene({ moment, onYes, onNo }: { moment: Moment; onYes?: () => void; onNo?: () => void }) {
  return (
    <Stage picture open={moment.open ? ['Notepad'] : []}>
      <div className="presence" data-open={moment.open}>
        <WindowFrame win={LIST} leaving={!moment.open} />
      </div>
      <Bar picture thumbs view={moment.view} clip={CLIP} onYes={onYes} onNo={onNo} />
    </Stage>
  )
}

export function Story({ onTry }: { onTry: () => void }) {
  const track = useRef<HTMLDivElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const motion = useMotion()
  const [place, setPlace] = useState({ step: 0, part: 0 })
  const [turn, setTurn] = useState(ASKS)
  const { step, part } = place

  useEffect(() => {
    if (!motion) return
    let frame = 0
    const read = () => {
      frame = 0
      const el = pin.current!
      const style = getComputedStyle(el)
      // A low window has no room for the pinned scene. The page then shows it as plain sections.
      if (style.position !== 'sticky') return setPlace((was) => (was.step ? { step: 0, part: 0 } : was))
      const r = track.current!.getBoundingClientRect()
      const past = parseFloat(style.top) - r.top
      const beside = innerWidth >= 900
      const start = beside ? 0 : (el.previousElementSibling as HTMLElement).offsetHeight
      const p = Math.min(1, Math.max(0, (past - start) / Math.max(1, r.height - start - el.offsetHeight)))
      // Beside the headline it grows first. Under the headline it grows on the way up.
      const g = Math.min(1, Math.max(0, beside ? p / GROW : past / start))
      track.current!.style.setProperty('--g', (g * g * (3 - 2 * g)).toFixed(4))
      const first = beside ? GROW * 0.8 : 0.01
      const at = ((p - first) / (1 - first)) * STEPS.length
      const now = p <= first ? 0 : Math.min(STEPS.length, Math.floor(at) + 1)
      // Rounded, so React works only when something on screen changes.
      const inside = now ? Math.round((at - now + 1) * 20) / 20 : 0
      setPlace((was) => (was.step === now && was.part === inside ? was : { step: now, part: inside }))
    }
    const ask = () => (frame ||= requestAnimationFrame(read))
    read()
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('scroll', ask)
      removeEventListener('resize', ask)
    }
  }, [motion])

  // Before anyone scrolls, the first screen plays the whole sentence by itself. The page arrives with the question, so it starts there.
  const started = useRef(false)
  useEffect(() => {
    if (!motion || step !== 0) return
    let i = started.current ? 0 : ASKS
    started.current = true
    let timer = 0
    const next = () => {
      setTurn(i)
      timer = window.setTimeout(next, LOOP[i]![0])
      i = (i + 1) % LOOP.length
    }
    next()
    return () => clearTimeout(timer)
  }, [motion, step])

  const moment = !motion ? asking(0) : step === 0 ? LOOP[turn]![1] : momentOf(step, part)
  const jump = (to: number) => {
    const [el, stuck] = [track.current!, pin.current!]
    const start = innerWidth >= 900 ? 0 : (stuck.previousElementSibling as HTMLElement).offsetHeight
    const first = start ? 0.01 : GROW * 0.8
    const p = first + ((to - 0.5) / STEPS.length) * (1 - first)
    scrollBy({ top: el.getBoundingClientRect().top - parseFloat(getComputedStyle(stuck).top) + start + p * (el.offsetHeight - start - stuck.offsetHeight), behavior: 'smooth' })
  }

  return (
    <section className="story" aria-labelledby="top" data-step={step} data-wide={(step === 4 && part > 0.6) || undefined}>
      <div ref={track} className="story-track">
        {/* The headline is see-through during the story. Tabbing back to its buttons brings the first screen back. */}
        <div className="hero-text" onFocus={() => step > 0 && scrollTo({ top: 0 })}>
          <Heading level={1} id="top">
            Use your computer in your own language
          </Heading>
          <Text as="p" type="large" color="secondary">
            SignOS is a Windows app for Deaf people who sign. Sign a command in ASL to your webcam, check it, and SignOS does it.
          </Text>
          <div className="actions">
            <Button variant="primary" size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
            <Button size="lg" label="Try it on this page" onClick={onTry} />
          </div>
        </div>
        <div ref={pin} className="story-pin">
          <div className="story-stage">
            <Scene moment={moment} onYes={() => jump(5)} onNo={() => jump(1)} />
            <p className="clip-label">Synthetic test clip, made with an avatar</p>
          </div>
          <div className="story-steps">
            <h2 className="sr-only">One sentence, from start to finish</h2>
            <ol>
              {STEPS.map(([title, text], i) => (
                <li key={title} data-now={step === i + 1 || undefined}>
                  <Heading level={3}>{title}</Heading>
                  <Text as="p">{text}</Text>
                  {!motion && <Scene moment={momentOf(i + 1, 1)} />}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}
