import { Button } from '@astryxdesign/core/Button'
import { useEffect, useRef, useState } from 'react'
import { yesWords } from '@app/viewModel'
import type { Action } from '@shared/actions'
import { usePc } from '../sim/usePc'
import { DOWNLOAD_URL } from '../links'
import { useMotion } from '../motion'
import { Shell } from '../Shell'
import { WAIT_SECONDS, type Session } from '../sim/session'
import { clamp } from '../draw/frame'
import type { World3d } from '../world/scene'
import type { Show } from '../world/screen'
import type { Thing } from '../world/things'

/** One scene and few words. The visitor scrolls through one command, and then picks the next ones. */

const PARTS = ['top', 'sign', 'check', 'done', 'try', 'end'] as const
const PICKS = ['Open YouTube', 'Close Notepad', 'Turn the volume up', 'Search for the weather', 'Write an email to Sam', 'Don’t close Notepad']

/** What an action brings to the computer. */
function broughtBy(a: Action): Thing | null {
  switch (a.type) {
    case 'open_website':
      return 'web'
    case 'web_search':
      return /weather/i.test(a.query) ? 'weather' : 'web'
    case 'volume':
    case 'set_volume':
      return 'sound'
    case 'draft_email':
      return 'mail'
    case 'open_file':
      return 'folder'
    case 'open_app':
      return /calc/i.test(a.app) ? 'calc' : /notepad/i.test(a.app) ? null : 'folder'
    default:
      return null
  }
}

function screenOf(s: Session): Show {
  if (s.offer) return { kind: 'ask', text: s.offer.question }
  if (s.result) return { kind: s.result.ok ? 'done' : 'no', text: s.result.ok ? 'Done.' : 'Nothing ran.' }
  if (s.sentence) return { kind: 'words', text: s.sentence, part: s.shown / s.sentence.split(' ').length }
  return { kind: 'rest', text: '' }
}

export function Home() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const world = useRef<World3d | null>(null)
  const [part, setPart] = useState(0)
  const [ready, setReady] = useState(false)
  const motion = useMotion()
  const pc = usePc()
  const { s } = pc
  const [typed, setTyped] = useState('')
  const [brings, setBrings] = useState<Thing | null>(null)

  // The scene is a large script, so the words come first.
  useEffect(() => {
    let open = true
    void Promise.all([import('../world/scene'), document.fonts.ready]).then(([{ createWorld }]) => {
      if (!open) return
      try {
        world.current = createWorld(canvas.current!, document.documentElement.dataset.motion !== 'off')
        setReady(true)
      } catch {
        // No 3D on this computer. The still picture stays, and everything can be pressed.
      }
    })
    return () => {
      open = false
      world.current?.end()
      world.current = null
    }
  }, [])
  useEffect(() => world.current?.setMotion(motion), [motion, ready])

  useEffect(() => {
    const read = () => {
      const tops = PARTS.map((id) => document.getElementById(id)!.offsetTop)
      const y = scrollY
      const i = Math.max(0, tops.findLastIndex((t) => t <= y + 1))
      const next = tops[i + 1]
      const p = i + (next === undefined ? 0 : clamp((y - tops[i]!) / (next - tops[i]!)))
      // The last part may be too short to reach the top of the window.
      setPart(y + innerHeight >= document.documentElement.scrollHeight - 4 ? PARTS.length - 1 : p)
    }
    read()
    addEventListener('scroll', read, { passive: true })
    addEventListener('resize', read)
    return () => {
      removeEventListener('scroll', read)
      removeEventListener('resize', read)
    }
  }, [])

  const near = Math.round(part)
  const words = clamp((part - 0.8) / 0.6)
  useEffect(() => {
    const w = world.current
    if (!w) return
    w.place(part)
    if (near === 1) w.show({ kind: 'words', text: 'Close Notepad', part: Math.round(words * 20) / 20 })
    else if (near === 2) w.show({ kind: 'ask', text: 'Close Notepad?' })
    else if (near === 3) w.show({ kind: 'done', text: 'Done.' })
    else if (near === 4) w.show(screenOf(s))
    else w.show({ kind: 'rest', text: '' })
  }, [part, near, words, s, ready])

  useEffect(() => {
    if (s.offer) setBrings(broughtBy(s.offer.action))
  }, [s.offer])
  const noteOpen = s.desktop.windows.some((win) => win.app === 'Notepad')
  const ran = s.result?.ok === true && !s.result.message.startsWith('Dropped')
  useEffect(() => {
    const w = world.current
    if (!w) return
    if (near !== 4) w.stand(near === 3 ? [] : ['note'])
    else w.stand([...(noteOpen ? (['note'] as const) : []), ...(ran && brings ? [brings] : [])])
  }, [near, noteOpen, ran, brings, ready])
  useEffect(() => {
    if (s.result && !s.result.ok) world.current?.nudge()
  }, [s.result])

  const pick = (sentence: string) => {
    pc.send({ type: 'reset' })
    pc.sign(sentence)
    // The answer has to be in the window, also in a small one.
    pc.box.current!.scrollIntoView({ block: 'nearest', behavior: motion ? 'smooth' : 'auto' })
  }
  const go = (id: string) => document.getElementById(id)!.scrollIntoView({ behavior: motion ? 'smooth' : 'auto' })

  return (
    <Shell page="home">
      <div className="world" data-ready={ready || undefined} aria-hidden="true">
        <canvas ref={canvas} />
      </div>
      <section id="top" className="part-top">
        <div className="say">
          <h1 className="huge">Use your computer in your own language</h1>
          <p className="lead">Sign in ASL. Windows does it.</p>
          <div className="say-ways">
            <Button variant="primary" size="lg" label="Try it" onClick={() => go('try')} />
            <a className="quiet-link" href={DOWNLOAD_URL}>
              Download
            </a>
          </div>
        </div>
      </section>
      <section id="sign" className="part-step">
        <h2 className="huge say">Sign it.</h2>
      </section>
      <section id="check" className="part-step">
        <div className="say">
          <h2 className="huge">Check it.</h2>
          <div className="say-ways">
            <Button variant="primary" size="lg" label="Yes, close it" onClick={() => go('done')} />
            <Button size="lg" label="No" onClick={() => go('sign')} />
          </div>
        </div>
      </section>
      <section id="done" className="part-step">
        <h2 className="huge say">Done.</h2>
      </section>
      <section id="try" className="part-try" aria-labelledby="try-title">
        <div className="say">
          <h2 id="try-title" className="lead">
            Now you. Pick one.
          </h2>
          <ul className="picks">
            {PICKS.map((text) => (
              <li key={text}>
                <button type="button" aria-pressed={s.sentence === text} onClick={() => pick(text)}>
                  {text}
                </button>
              </li>
            ))}
            <li>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (typed.trim()) pick(typed)
                }}
              >
                <input name="command" aria-label="Your own command" placeholder="Type your own…" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} enterKeyHint="go" />
              </form>
            </li>
          </ul>
          <div ref={pc.box} tabIndex={-1} className="answer" onKeyDown={(e) => e.key === 'Escape' && s.offer && pc.answer(false)}>
            {s.offer ? (
              <div className="say-ways">
                <span className="timer" data-left={s.offer.left ?? undefined} style={{ '--left': s.offer.left === null ? 0 : (WAIT_SECONDS - s.offer.left + 1) / WAIT_SECONDS } as React.CSSProperties}>
                  <Button variant="primary" size="lg" label={yesWords(s.offer.action)} onClick={() => pc.answer(true)} />
                </span>
                <Button size="lg" label="No" onClick={() => pc.answer(false)} />
              </div>
            ) : null}
            <p role="status" className={s.offer && ready ? 'sr-only' : undefined}>
              {s.offer ? `${s.offer.question} ${s.offer.left === null ? 'Choose Yes or No.' : `Runs by itself in ${WAIT_SECONDS} seconds.`}` : (s.result?.message ?? '')}
            </p>
          </div>
        </div>
      </section>
      <section id="end" className="part-end">
        <div className="say">
          <h2 className="huge">Try it on your PC.</h2>
          <div className="say-ways">
            <Button variant="primary" size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
            <a className="quiet-link" href="/live">
              Test it in the browser
            </a>
          </div>
        </div>
      </section>
    </Shell>
  )
}
