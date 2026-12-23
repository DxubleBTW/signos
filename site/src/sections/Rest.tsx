import { Button } from '@astryxdesign/core/Button'
import { Heading } from '@astryxdesign/core/Heading'
import { Link } from '@astryxdesign/core/Link'
import { Text } from '@astryxdesign/core/Text'
import { useEffect, useRef, useState } from 'react'
import { describeAction } from '@engine/describe'
import { assess } from '@engine/safety'
import { yesWords } from '@app/viewModel'
import { GROUPS, lookUp, type Line } from '../data/sentences'
import { Bar, type BarView } from '../desktop/Bar'
import { WAIT_SECONDS } from '../sim/session'
import { Stage, WindowFrame } from '../desktop/Stage'
import { Icon } from '../Icon'
import { DEMO_CAPTIONS_URL, DEMO_VIDEO_URL, DOWNLOAD_URL } from '../links'
import { motionOn } from '../motion'
import { LIST } from '../sim/desktop'

/** Marks an element once it is on screen, for things that move in one time. Without scripts everything is simply there. */
function useSeen<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current!
    if (!motionOn() || el.getBoundingClientRect().top < innerHeight) return
    el.dataset.wait = ''
    const watch = new IntersectionObserver(
      ([e]) => {
        if (!e!.isIntersecting) return
        delete el.dataset.wait
        watch.disconnect()
      },
      { rootMargin: '0px 0px -18% 0px' }
    )
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return ref
}

/** Only the words, to see when two lines say the same. */
const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '')

function Sentences({ title, note, lines, now, onNow, onSign }: { title: string; note: string; lines: Line[]; now: string; onNow: (s: string) => void; onSign: (s: string) => void }) {
  const ref = useSeen<HTMLDivElement>()
  return (
    <div ref={ref} className="group">
      <div className="group-text">
        <Heading level={3}>{title}</Heading>
        <Text as="p" color="secondary">
          {note}
        </Text>
      </div>
      <ul>
        {lines.map(({ sentence, does }) => (
          <li key={sentence}>
            <button type="button" className="line" data-line={sentence} data-now={now === sentence || undefined} onClick={() => onSign(sentence)} onFocus={() => onNow(sentence)} onPointerEnter={() => onNow(sentence)}>
              <span className="line-said">{sentence}</span>
              {does && plain(does) !== plain(sentence) && <span className="line-does">{does}</span>}
              <Icon name="play" size={16} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function previewOf(sentence: string): BarView {
  const { group, line } = lookUp(sentence)
  if (!line.action) return { kind: 'result', ok: false, message: 'This does not look like something SignOS can do, so nothing ran.' }
  const { question } = describeAction(line.action, 'Notepad')
  const { warnings } = assess(line.action, { by: 'rules', targetWindow: 'Notepad' })
  return { kind: 'question', words: sentence.toLowerCase(), question, warnings, left: group === 'runs' ? WAIT_SECONDS : null, sure: group === 'asks', yes: yesWords(line.action) }
}

export function Commands({ onSign }: { onSign: (s: string) => void }) {
  const groups = useRef<HTMLDivElement>(null)
  const [now, setNow] = useState(GROUPS.runs[0]!.sentence)
  // The sentence that passes the middle of the window is the one on the small desktop.
  useEffect(() => {
    const watch = new IntersectionObserver((seen) => seen.forEach((e) => e.isIntersecting && setNow((e.target as HTMLElement).dataset.line!)), { rootMargin: '-46% 0px -46% 0px' })
    for (const el of groups.current!.querySelectorAll('[data-line]')) watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const on = { now, onNow: setNow, onSign }
  return (
    <section id="commands" className="wrap commands" aria-labelledby="commands-title">
      <div className="intro">
        <Heading level={2} id="commands-title">
          What you can sign
        </Heading>
        <Text as="p" type="large" color="secondary">
          Every sentence becomes one action from a fixed list. SignOS cannot do anything that is not on it. Press a sentence to run it on the desktop above.
        </Text>
      </div>
      <div className="preview">
        <Stage picture open={['Notepad']}>
          <WindowFrame win={LIST} />
          <Bar picture thumbs clip={null} view={previewOf(now)} />
        </Stage>
      </div>
      <div ref={groups} className="groups">
        <Sentences {...on} title="Runs after five seconds" note="You see what will happen first, and you can say no. You choose how long it waits, or make it always wait for Yes." lines={GROUPS.runs} />
        <Sentences {...on} title="Always waits for Yes" note="Typing, pasting, saving, closing and pressing Enter can lose or send something. No setting turns this question off." lines={GROUPS.asks} />
        <Sentences {...on} title="Never runs" note="A sentence with “don’t” is not a command. Neither is something you tell a friend." lines={GROUPS.never} />
      </div>
    </section>
  )
}

const READ_RIGHT = ['Open Notepad', 'Turn the volume up', 'Close Notepad', 'My sister is visiting next week']

export function Mistakes() {
  const ref = useSeen<HTMLDivElement>()
  return (
    <section className="band" aria-labelledby="mistakes-title">
      <div className="wrap mistakes">
        <div className="intro">
          <Heading level={2} id="mistakes-title">
            Sign reading makes mistakes, so SignOS asks first
          </Heading>
          <Text as="p" type="large" color="secondary">
            On December 23, 2026, we played 10 synthetic clips to the live service, twice. It read 10 of the 20 right. That is why you always see your words and the question before anything runs.
          </Text>
        </div>
        <div ref={ref} className="readings">
          <div className="reading-list">
            <Heading level={3}>Right both times</Heading>
            <ul>
              {READ_RIGHT.map((s, i) => (
                <li key={s} style={{ '--i': i } as React.CSSProperties}>
                  <Icon name="check" size={20} /> {s}
                </li>
              ))}
            </ul>
            <Text as="p">“Search for the weather in Boston” and “Don’t close Notepad” were right once. The other four clips were wrong both times.</Text>
          </div>
          <div className="reading-list">
            <Heading level={3}>The 10 it got wrong</Heading>
            <Text as="p">
              One clip signed “Search for the weather in Boston”. SignOS read “Look for snow in Boston” and asked before it searched. That is the moment to say no.
            </Text>
            <div className="misread-bar" aria-hidden="true">
              <Bar picture thumbs clip={null} view={{ kind: 'question', words: 'look for snow in Boston', question: 'Search the web for "snow in Boston"?', warnings: [], left: WAIT_SECONDS, sure: false, yes: yesWords({ type: 'web_search', query: 'snow in Boston' }) }} />
            </div>
            <Text as="p">The other nine ran nothing.</Text>
          </div>
        </div>
        <div className="two">
          <div className="reading-list">
            <Heading level={3}>No Deaf person and no signer has tested SignOS</Heading>
            <Text as="p">We built it for a hackathon, and the developer does not know ASL. Every measurement on this page comes from synthetic clips made with an avatar. We do not know how well it reads a real person.</Text>
          </div>
          <div className="reading-list">
            <Heading level={3}>No real screen reader was used</Heading>
            <Text as="p">An automatic accessibility scan of 47 app screens found no problems under the WCAG 2.2 AA rules it covers. We also looked at high contrast colors, 200% zoom, larger text and reduced motion by hand.</Text>
          </div>
        </div>
      </div>
    </section>
  )
}

const FLOWS = [
  ['Finding your hands and reading a thumb', 'Stays on your PC', 'While the camera is on', 0],
  ['Settings and shortcuts', 'Stays on your PC', 'Always. The access code is stored encrypted', 0],
  ['The history of your commands', 'Stays on your PC', 'In memory only. It holds the last 100 and is gone when SignOS closes', 0],
  ['Live camera picture', 'Sign-Speak', 'Only while SignOS listens', 1],
  ['The question the avatar signs', 'Sign-Speak', 'When the avatar is on. It can include a window title', 1],
  ['Your access code', 'The SignOS server', 'When a session starts', 1],
  ['The words of one sentence', 'The SignOS server, then Claude', 'When the built-in rules do not know the sentence and “Ask Claude” is on', 2],
  ['A recording of one sentence', 'The SignOS server, then Sign-Speak', 'Only in the slower mode, which records first and reads after. SignOS keeps it in memory and never saves it to your disk', 2]
] as const

export function Privacy() {
  const ref = useSeen<HTMLTableElement>()
  return (
    <section id="privacy" className="wrap privacy" aria-labelledby="privacy-title">
      <div className="intro">
        <Heading level={2} id="privacy-title">
          Where your camera picture goes
        </Heading>
        <Text as="p" type="large" color="secondary">
          Sign-Speak reads the signs, so it gets the live picture while SignOS listens. SignOS never sends screenshots, file lists or window lists, and never records or sends sound.
        </Text>
      </div>
      <table ref={ref} role="table">
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              What
            </th>
            <th role="columnheader" scope="col">
              Where it goes
            </th>
            <th role="columnheader" scope="col">
              When
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {FLOWS.map(([what, where, when, hops], i) => (
            <tr role="row" key={what} data-hops={hops} style={{ '--i': i } as React.CSSProperties}>
              <th role="rowheader" scope="row">
                {what}
              </th>
              <td role="cell" className="where">
                {where}
              </td>
              <td role="cell">{when}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Text as="p">The SignOS server never logs your sentences. It logs event names, token counts, costs, status codes, and which access code was used.</Text>
    </section>
  )
}

/** Shows up by itself once links.ts has an address. */
export function Demo({ url = DEMO_VIDEO_URL, captions = DEMO_CAPTIONS_URL }: { url?: string; captions?: string }) {
  if (!url) return null
  return (
    <section id="demo" className="wrap demo" aria-labelledby="demo-title">
      <Heading level={2} id="demo-title">
        Demo video
      </Heading>
      {url.startsWith('/') ? (
        <video controls preload="metadata" src={url} aria-labelledby="demo-title">
          <track kind="captions" srcLang="en" label="English" src={captions} default />
        </video>
      ) : (
        <Link href={url} isExternalLink type="large">
          Watch the demo video
        </Link>
      )}
    </section>
  )
}

function SmartScreen() {
  const [more, setMore] = useState(false)
  const [ran, setRan] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const go = (then: () => void) => {
    then()
    box.current?.focus({ preventScroll: true })
  }
  return (
    <figure className="smart">
      <div ref={box} tabIndex={-1} className="smart-box" role="group" aria-label="Practice copy of the Windows message">
        {ran ? (
          <>
            <p className="smart-title">That is all</p>
            <p>On your PC, the SignOS installer opens now.</p>
            <div className="smart-buttons">
              <button type="button" onClick={() => go(() => (setRan(false), setMore(false)))}>
                Start over
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="smart-title">Windows protected your PC</p>
            <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
            {more ? (
              <p className="smart-more">
                App: SignOS-Setup-1.0.0.exe
                <br />
                Publisher: Unknown publisher
              </p>
            ) : (
              <button type="button" className="smart-link" onClick={() => go(() => setMore(true))}>
                More info
              </button>
            )}
            <div className="smart-buttons">
              {more && (
                <button type="button" onClick={() => go(() => setRan(true))}>
                  Run anyway
                </button>
              )}
              <span>Don’t run</span>
            </div>
          </>
        )}
      </div>
      <figcaption>A practice copy. Press the same buttons here to see what comes next.</figcaption>
    </figure>
  )
}

export function Install() {
  return (
    <section id="install" className="band" aria-labelledby="install-title">
      <div className="wrap install">
        <div>
          <Heading level={2} id="install-title">
            Install it
          </Heading>
          <ol className="steps">
            <li>
              <Heading level={3}>Download the installer</Heading>
              <Text as="p">The file is 124 MB. SignOS was made and tested on Windows 11. You also need a webcam and an internet connection.</Text>
              <Button variant="primary" size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
            </li>
            <li>
              <Heading level={3}>Get past the Windows warning</Heading>
              <Text as="p">Windows warns about apps that are not signed with a paid certificate, and SignOS is not signed. Choose “More info”, then “Run anyway”.</Text>
            </li>
            <li>
              <Heading level={3}>Practice with your hands</Heading>
              <Text as="p">SignOS shows you how to stay in view and how to answer with a thumb. Practice runs nothing on your PC.</Text>
            </li>
            <li>
              <Heading level={3}>Enter your access code</Heading>
              <Text as="p">Signing needs a code. Judges find theirs in our submission form. We cannot give codes to other people yet. Typing commands works without one, and the desktop on this page needs nothing.</Text>
            </li>
          </ol>
        </div>
        <SmartScreen />
      </div>
    </section>
  )
}

export function End() {
  const [no, setNo] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  return (
    <section className="end" data-sky="evening" aria-labelledby="end-title">
      <Stage label="One last question" open={[]}>
        <div className="end-text">
          <Heading level={2} id="end-title" color="inherit">
            One last question
          </Heading>
        </div>
        <div ref={box} tabIndex={-1} className="end-bar stage-focus">
          {no ? (
            <Bar clip={null} view={{ kind: 'result', ok: true, message: 'Dropped. Nothing ran.', undo: true }} onUndo={() => (box.current?.focus({ preventScroll: true }), setNo(false))} />
          ) : (
            <div className="bar">
              <div className="bar-in">
                <div className="card">
                  <p className="card-question">Download SignOS?</p>
                  <p className="bar-small">For Windows. The file is not signed, so Windows will warn you first.</p>
                  <div className="card-answers">
                    <span className="yes">
                      <Button variant="primary" size="lg" label="Yes, download it" icon={<Icon name="check" />} href={DOWNLOAD_URL} />
                    </span>
                    <Button size="lg" label="No" onClick={() => (box.current?.focus({ preventScroll: true }), setNo(true))} />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </Stage>
    </section>
  )
}
