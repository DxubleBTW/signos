import { Heading } from '@astryxdesign/core/Heading'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState } from 'react'
import { yesWords } from '@app/viewModel'
import { clipFor } from '../data/clips'
import { Bar, type BarView } from '../desktop/Bar'
import { Stage, WindowFrame } from '../desktop/Stage'
import { useMotion } from '../motion'

/** One desktop, one command, twice: a prompt that waits for speech, then the SignOS bar. The studies are open in a window beside it. */

const CLIP = clipFor('Open Notepad')
const listening = (shown: number): BarView => ({ kind: 'listening', words: ['open', 'notepad'], shown })
const READY: BarView = { kind: 'idle', text: 'Sign a command.', small: 'For example: open Notepad, or turn the volume down.' }
const asking = (held: number): BarView => ({
  kind: 'question', words: 'open notepad', question: 'Open Notepad?', warnings: [], left: null, sure: false, yes: yesWords({ type: 'open_app', app: 'notepad' }), held
})
/** How long each moment stays, and what the bar shows. The first two belong to the voice prompt. */
const MOMENTS: [number, BarView][] = [
  [2600, READY],
  [1900, READY],
  [900, listening(0)],
  [700, listening(1)],
  [1100, listening(2)],
  [1100, asking(0)],
  [1000, asking(1)],
  [0, { kind: 'result', ok: true, message: 'Opened Notepad.', undo: true }]
]
const [GAVE_UP, SIGNING, OPEN] = [1, 2, MOMENTS.length - 1]

export function Why() {
  const motion = useMotion()
  const show = useRef<HTMLDivElement>(null)
  // Without scripts or motion, the end of the story is there from the start.
  const [at, setAt] = useState(OPEN)
  /** Set by the buttons. It keeps the voice prompt on screen, and only then is the outcome read out. */
  const [picked, setPicked] = useState<'voice' | 'sign' | null>(null)

  useEffect(() => {
    if (!motion) return setAt(OPEN)
    if (show.current!.getBoundingClientRect().top < innerHeight) return
    setAt(0)
    setPicked(null)
  }, [motion])

  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setSeen(e!.isIntersecting), { threshold: 0.6 })
    watch.observe(show.current!)
    return () => watch.disconnect()
  }, [])

  const stays = at === OPEN || (picked === 'voice' && at === GAVE_UP)
  useEffect(() => {
    if (!motion || !seen || stays) return
    const t = setTimeout(() => setAt(at + 1), MOMENTS[at]![0])
    return () => clearTimeout(t)
  }, [motion, seen, stays, at])

  const pick = (what: 'voice' | 'sign') => {
    setPicked(what)
    show.current!.scrollIntoView({ block: 'nearest', behavior: motion ? 'smooth' : 'auto' })
    setAt(what === 'voice' ? (motion ? 0 : GAVE_UP) : motion ? SIGNING : OPEN)
  }
  const news = picked === 'voice' && at === GAVE_UP ? 'No speech came in. Nothing opened.' : picked === 'sign' && at === OPEN ? 'SignOS read “open notepad”. Notepad is open.' : ''

  return (
    <section className="why" aria-labelledby="why-title">
      <Stage tall open={at === OPEN ? ['Notepad', 'Chrome'] : ['Chrome']}>
        <div className="why-grid">
          <div className="why-text">
            <Heading level={2} id="why-title">
              Voice control needs speech. SignOS takes ASL.
            </Heading>
            <Text as="p" type="large">
              Windows can be controlled by voice. That needs speech. SignOS takes the same kind of command in ASL. Watch one desktop wait for speech, then for signs.
            </Text>
            <div className="chips">
              <button type="button" className="chip" aria-pressed={at < SIGNING} onClick={() => pick('voice')}>
                Voice prompt, no speech
              </button>
              <button type="button" className="chip" aria-pressed={at >= SIGNING} onClick={() => pick('sign')}>
                The same command in ASL
              </button>
            </div>
          </div>
          <div ref={show} className="why-show" aria-hidden="true">
            <div className="voice" data-over={at >= GAVE_UP || undefined}>
              <span className="voice-name">Voice prompt</span>
              <span className="voice-slot">
                {at >= GAVE_UP ? 'No speech came in. Nothing opened.' : 'Say a command'}
                {at < GAVE_UP && <span className="caret" />}
              </span>
            </div>
            <div className="why-space">{at === OPEN && <WindowFrame win={{ app: 'Notepad', title: 'Untitled - Notepad', text: '' }} />}</div>
            <div className="why-bar">
              <Bar picture thumbs view={MOMENTS[at]![1]} clip={CLIP} />
            </div>
          </div>
          <WindowFrame win={{ app: 'Chrome', title: 'Deaf people and ASL - Chrome', text: '' }}>
            <div className="proof">
              <figure className="proof-first">
                <blockquote>
                  “Deaf American Sign Language (ASL) users are members of a linguistic and cultural minority group in the United States comprising approximately 250&nbsp;000 to &gt;500&nbsp;000 people.”
                </blockquote>
                <figcaption>
                  <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9257506/">James and others, Public Health Reports, 2021</a>
                </figcaption>
              </figure>
              <p>In two studies, Deaf people signed commands to a personal assistant. A person behind the scenes did the reading, not software.</p>
              <figure>
                <blockquote>“Results indicate a slight usability preference for ASL.”</blockquote>
                <figcaption>
                  Next to Tap to Alexa and smart home apps. <a href="https://arxiv.org/abs/2404.14605">Tran and others, CHI 2024</a>
                </figcaption>
              </figure>
              <figure>
                <blockquote>
                  “participants significantly preferred ASL over touch-based apps with dirty hands, although not to a larger extent than in comparable previous work with clean hands.”
                </blockquote>
                <figcaption>
                  In a simulated kitchen. <a href="https://arxiv.org/abs/2404.14610">DeVries and others, CHI 2024 extended abstracts</a>
                </figcaption>
              </figure>
              <p>Both studies tested personal assistants. Neither one tested SignOS.</p>
            </div>
          </WindowFrame>
        </div>
      </Stage>
      <p className="clip-label">A simulation. The voice prompt is a drawing. The signer is a synthetic test clip, made with an avatar.</p>
      <p role="status" className="sr-only">
        {news}
      </p>
    </section>
  )
}
