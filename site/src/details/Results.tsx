import { useRef, useState } from 'react'
import { yesWords } from '@app/viewModel'
import { RESULTS } from '../data/results'
import { Bar } from '../desktop/Bar'
import { motionOn } from '../motion'
import { WAIT_SECONDS } from '../sim/session'
import { Teach } from './Teach'
import { Tries } from './Tries'

const { misread, reading, avatar, hands, claude, live, ordinary } = RESULTS
const TOTAL = reading.median + RESULTS.deciding + avatar.median

/** A real wrong reading. The visitor can stop it, as the app expects people to. */
function Misread() {
  const [answer, setAnswer] = useState<boolean | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const say = (yes: boolean | null) => {
    box.current!.focus({ preventScroll: true })
    setAnswer(yes)
  }
  const action = { type: 'web_search', query: misread.query } as const
  return (
    <div className="misread">
      <h3>This one went wrong. What do you answer?</h3>
      <p>
        The avatar signed “{misread.signed}”.
      </p>
      <div ref={box} tabIndex={-1} className="misread-bar" role="group" aria-label="A wrong reading" onKeyDown={(e) => e.key === 'Escape' && answer === null && say(false)}>
        <Bar
          clip={null}
          view={
            answer === null
              ? { kind: 'question', words: misread.read.toLowerCase(), question: `Search the web for "${misread.query}"?`, warnings: [], left: null, sure: false, yes: yesWords(action) }
              : { kind: 'result', ok: !answer, message: answer ? `It would have searched for ${misread.query}.` : 'Dropped. Nothing ran.', undo: false }
          }
          onYes={() => say(true)}
          onNo={() => say(false)}
        />
      </div>
      <p role="status">
        {answer === null ? '' : answer ? 'A quick Yes lets a mistake through. ' : 'You caught it. '}
        {answer !== null && (
          <button type="button" className="text-button" onClick={() => say(null)}>
            Try again
          </button>
        )}
      </p>
      <p className="soft">A search is a safe action, so it runs by itself after {WAIT_SECONDS} seconds. Until then you can say No.</p>
    </div>
  )
}

/** The blue line takes exactly as long as SignOS does. */
function Wait() {
  const line = useRef<SVGPathElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const [at, setAt] = useState<'rest' | 'reading' | 'signing' | 'done'>('rest')
  const run = useRef(0)
  const start = () => {
    const mine = ++run.current
    if (!motionOn()) return setAt('done')
    setAt('reading')
    const began = performance.now()
    const tick = () => {
      if (mine !== run.current || !line.current) return
      const t = Math.min(TOTAL, (performance.now() - began) / 1000)
      const part = t < reading.median ? (t / reading.median) * 0.6 : 0.6 + ((t - reading.median) / (TOTAL - reading.median)) * 0.4
      line.current.style.strokeDashoffset = String(1 - part)
      clock.current!.textContent = t.toFixed(1)
      setAt(t >= TOTAL ? 'done' : t >= reading.median ? 'signing' : 'reading')
      if (t < TOTAL) requestAnimationFrame(tick)
    }
    tick()
  }
  return (
    <div className="wait" data-at={at}>
      <div className="wait-head">
        <h3>You wait about two seconds to see your words</h3>
        <button type="button" className="filter" onClick={start}>
          {at === 'rest' ? 'Wait with me' : 'Again'}
        </button>
        <p className="wait-clock" aria-hidden="true">
          <span ref={clock}>{TOTAL.toFixed(1)}</span> s
        </p>
      </div>
      <svg viewBox="0 0 1000 150" aria-hidden="true">
        <path className="wait-under" d="M10 118H360C500 118 545 16 460 16C375 16 420 118 560 118H990" />
        <path ref={line} className="wait-line" pathLength="1" d="M10 118H360C500 118 545 16 460 16C375 16 420 118 560 118H990" />
      </svg>
      <ol className="wait-steps">
        <li>You lower your hands</li>
        <li>
          <strong>{reading.median.toFixed(1)} s</strong> Your words and the action show
        </li>
        <li>
          <strong>{avatar.median} s more</strong> The avatar signs the question
        </li>
      </ol>
      <p className="soft">
        Medians: {reading.sentences} sentences for the words ({reading.from} to {reading.to} s), {avatar.questions} questions for the avatar. The built-in rules decide in {RESULTS.deciding * 1000} ms.
      </p>
    </div>
  )
}

export function Results() {
  return (
    <section id="results" className="part results" aria-labelledby="results-title">
      <div className="part-head">
        <h2 id="results-title" className="part-title">
          The words alone miss half. The movement finds most of the rest.
        </h2>
        <p>
          Two avatars each signed {RESULTS.commands} commands that we had kept out of development. They are generated, not people, and they sign more alike than people do. Expect fewer right for you.
        </p>
      </div>
      <Tries />
      <p>
        SignOS left all {ordinary.of} ordinary sentences alone, each time. Measured on {RESULTS.date}. We read this set twice, and changed the limits for a match in between, using other clips.
      </p>
      <Teach />
      <div className="results-grid">
        <div className="live-run">
          <h3>
            In the finished app, {live.right} of {live.commands} commands came out right
          </h3>
          <p>
            We played {live.clips} more synthetic clips through SignOS and the live service. It also left {live.alone} of {live.ordinary} ordinary sentences alone.
          </p>
          <table role="table">
            <caption>The three that went wrong</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">
                  The avatar signed
                </th>
                <th role="columnheader" scope="col">
                  What SignOS did
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {live.wrong.map(([signed, did]) => (
                <tr role="row" key={signed}>
                  <th role="rowheader" scope="row">
                    {signed}
                  </th>
                  <td role="cell">{did}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Misread />
      </div>
      <Wait />
      <div className="results-grid lists">
        <div>
          <h3>Also measured</h3>
          <ul className="plain">
            <li>
              Hand tracking ran at {hands.from} to {hands.to} frames a second on {hands.clips} clips. None gave a false thumb answer. The longest accidental thumb was {hands.longestAccident} of the {hands.needed} second needed.
            </li>
            <li>
              Claude read {claude.right} of {claude.of} typed test sentences right, for ${claude.dollars} in total.
            </li>
            <li>One person who does not sign copied the avatar at a real webcam and taught SignOS. “Make it louder” and “Copy this” worked. They found the other commands too hard to copy.</li>
            <li>An automatic scan of {RESULTS.screens} app screens found no problems under the WCAG 2.2 AA rules it covers.</li>
          </ul>
        </div>
        <div>
          <h3>Not tested yet</h3>
          <ul className="plain">
            <li>Any use by a Deaf person or another signer. The developer does not know ASL.</li>
            <li>A real screen reader.</li>
            <li>Any Windows except Windows 11, or a screen that Windows scales above 100%.</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
