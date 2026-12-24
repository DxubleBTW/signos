import { useEffect, useId, useRef, useState } from 'react'
import { onHands } from '@realtime/hands'
import type { Signs } from '@shared/api'
import type { HandPoints } from '@shared/media'
import type { Settings } from '@shared/settings'
import { HandTrace } from '../common/HandTrace'
import { Icon } from '../common/Icon'
import { createTake } from '../lib/take'
import { usePanelCamera } from './Practice'

const OWN = ''

/** The avatar signing one command, for someone who wants to copy it. */
function Example({ clip, sentence }: { clip: string | null; sentence: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setUrl(null)
    if (!clip) return
    let made: string | null = null
    let alive = true
    fetch(`signos-clip://sample/${clip}`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('missing'))))
      .then((b) => alive && setUrl((made = URL.createObjectURL(b))))
      .catch(() => undefined)
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [clip])

  const play = (rate: number) => {
    setSlow(rate < 1)
    if (!video.current) return
    video.current.playbackRate = rate
    video.current.currentTime = 0
    void video.current.play()
  }
  return (
    <figure className="teach-tile">
      <div className="teach-picture">
        {url ? <video ref={video} src={url} muted playsInline aria-label={`A generated avatar signs "${sentence}"`} /> : <Icon name="play" />}
      </div>
      <figcaption className="row">
        {url ? (
          <>
            <button type="button" onClick={() => play(1)}>
              <Icon name="play" /> Watch it
            </button>
            <button type="button" aria-pressed={slow} onClick={() => play(0.5)}>
              Watch it slowly
            </button>
          </>
        ) : (
          <span className="muted">There is no example for these words. Sign them your way.</span>
        )}
      </figcaption>
    </figure>
  )
}

type Step = 'teach' | 'check'
interface Note {
  text: string
  ok: boolean
  /** Moves that were not known, which the user can add as one more example. */
  add?: HandPoints[]
}

export function SignsPage({ settings }: { settings: Settings }) {
  const id = useId()
  const [signs, setSigns] = useState<Signs | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [own, setOwn] = useState('')
  const [step, setStep] = useState<Step>('teach')
  const [signing, setSigning] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const [listNote, setListNote] = useState<string | null>(null)
  const [forgetting, setForgetting] = useState<string | null>(null)
  const listHeading = useRef<HTMLHeadingElement>(null)
  const camera = usePanelCamera(settings.cameraId, true)

  const load = () => window.signos.listSigns().then(setSigns)
  useEffect(() => void load(), [])

  const commands = signs?.commands ?? []
  const phrases = settings.shortcuts.map((s) => s.phrase)
  const choice = picked ?? commands[0]?.sentence ?? OWN
  const sentence = choice === OWN ? own.replace(/\s+/g, ' ').trim() : choice

  const pick = (next: string) => {
    setPicked(next)
    setStep('teach')
    setNote(null)
  }
  const teach = async (hands: HandPoints[]) => {
    const result = await window.signos.teachSign(sentence, hands)
    if (!result.ok) return setNote({ text: result.message, ok: false })
    setNote({ text: 'Saved on this PC. Now sign it again, and SignOS checks that it knows it.', ok: true })
    setStep('check')
    await load()
  }
  const taken = async (hands: HandPoints[]) => {
    if (!sentence) return setNote({ text: 'Type your words first.', ok: false })
    if (step === 'teach') return teach(hands)
    const known = await window.signos.matchSign(hands)
    const same = known !== null && known.toLowerCase() === sentence.toLowerCase()
    setNote(
      same
        ? { text: `SignOS knew it: "${sentence}"`, ok: true }
        : { text: known ? `SignOS took that for "${known}".` : 'SignOS was not sure that time. Another example helps.', ok: false, add: hands }
    )
  }
  const latest = useRef(taken)
  latest.current = taken

  useEffect(() => {
    if (camera.status !== 'on') return
    const take = createTake()
    return onHands((frame) => {
      const { is, hands } = take(frame, performance.now())
      setSigning(is === 'signing')
      if (is === 'done') void latest.current(hands!)
    })
  }, [camera.status])

  const forget = async (which: string) => {
    await window.signos.forgetSigns(which)
    setForgetting(null)
    setListNote(`SignOS forgot how you sign "${which}".`)
    if (which === sentence) setStep('teach')
    await load()
    requestAnimationFrame(() => listHeading.current?.focus())
  }

  const on = camera.status === 'on'
  return (
    <div className="stack page-sections">
      <section className="stack">
        <p>Sign a command once, and SignOS remembers how your hands moved. It then knows the command even when the words come through wrong.</p>
        <div className="field">
          <label htmlFor={`${id}-pick`}>Command</label>
          <p id={`${id}-order`} className="muted">
            The quickest ones to copy come first.
          </p>
          <select id={`${id}-pick`} aria-describedby={`${id}-order`} value={choice} onChange={(e) => pick(e.target.value)}>
            {commands.map((c) => (
              <option key={c.sentence}>{c.sentence}</option>
            ))}
            {phrases.length > 0 && (
              <optgroup label="Your shortcuts">
                {phrases.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </optgroup>
            )}
            <option value={OWN}>Another command</option>
          </select>
        </div>
        {choice === OWN && (
          <div className="field">
            <label htmlFor={`${id}-own`}>What the command says</label>
            <input
              id={`${id}-own`}
              type="text"
              value={own}
              maxLength={200}
              placeholder="open Paint"
              onChange={(e) => {
                setOwn(e.target.value)
                setStep('teach')
                setNote(null)
              }}
            />
          </div>
        )}
        <div className="teach">
          <Example key={choice} clip={commands.find((c) => c.sentence === choice)?.clip ?? null} sentence={sentence} />
          <div className="teach-tile">
            <div className="teach-picture" data-signing={signing}>
              {on ? (
                <div className="practice-picture">
                  <video ref={camera.video} muted playsInline aria-label="Your camera" />
                  <HandTrace ink={signing} />
                </div>
              ) : (
                <Icon name="hand" />
              )}
            </div>
            <div className="row">
              {on ? (
                <button type="button" onClick={camera.stop}>
                  Turn off my camera
                </button>
              ) : (
                <button type="button" className="primary" disabled={camera.status === 'starting'} onClick={() => void camera.start()}>
                  {camera.status === 'failed' ? 'Try again' : camera.status === 'starting' ? 'The camera is starting' : 'Turn on my camera'}
                </button>
              )}
            </div>
          </div>
        </div>
        {camera.problem && (
          <p className="error" role="alert">
            {camera.problem}
          </p>
        )}
        <div role="status" className="teach-status">
          {note && <p className={note.ok ? undefined : 'error'}>{note.text}</p>}
          {on && sentence && !note && <p>{signing ? 'Watching. Put your hands down when you finish.' : `Sign "${sentence}" now.`}</p>}
        </div>
        {(step === 'check' || note?.add) && (
          <div className="row">
            {note?.add && (
              <button type="button" className="primary" onClick={() => void teach(note.add!)}>
                Use that as another example
              </button>
            )}
            {step === 'check' && (
              <button
                type="button"
                onClick={() => {
                  setStep('teach')
                  setNote(null)
                }}
              >
                Teach it again
              </button>
            )}
          </div>
        )}
        <p className="muted">SignOS finds your hands on this PC. This page sends no video anywhere and uses no credits.</p>
      </section>

      <section aria-labelledby={`${id}-list`} className="stack">
        <h2 id={`${id}-list`} ref={listHeading} tabIndex={-1}>
          What SignOS knows from you
        </h2>
        <div role="status">{listNote && <p>{listNote}</p>}</div>
        {signs && signs.taught.length === 0 && <p>Nothing yet. SignOS also learns when you sign a command and say Yes{settings.learnSigns ? '' : ', but you turned that off in settings'}.</p>}
        {signs && signs.taught.length > 0 && (
          <ul className="item-list">
            {signs.taught.map((t) => (
              <li key={t.sentence}>
                <div className="item-text">
                  <p className="item-title">"{t.sentence}"</p>
                  <p className="muted">{t.times === 1 ? '1 example' : `${t.times} examples`}</p>
                </div>
                <div className="row">
                  {forgetting === t.sentence ? (
                    <>
                      <button type="button" className="danger" onClick={() => void forget(t.sentence)}>
                        Forget<span className="sr-only"> "{t.sentence}"</span>
                      </button>
                      <button type="button" autoFocus onClick={() => setForgetting(null)}>
                        Keep it
                      </button>
                    </>
                  ) : (
                    <button type="button" onClick={() => setForgetting(t.sentence)}>
                      Forget<span className="sr-only"> "{t.sentence}"</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
