import { useEffect, useId, useState, type FormEvent } from 'react'
import { suggest } from '../lib/suggest'

export function TypeCommand() {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.replace(/\s+/g, ' ').trim()
    if (clean === '') return setProblem('Type a command first.')
    setProblem(null)
    setText('')
    void window.signos.submitText(clean)
  }

  return (
    <form className="type-command" onSubmit={submit}>
      <label htmlFor={`${id}-typed`}>Type a command instead</label>
      <div className="type-row">
        <input id={`${id}-typed`} type="text" value={text} maxLength={500} autoComplete="off" aria-describedby={problem ? `${id}-problem` : undefined} aria-invalid={problem ? true : undefined} onChange={(e) => setText(e.target.value)} />
        <button type="submit">Submit</button>
      </div>
      {problem && (
        <p id={`${id}-problem`} className="error">
          {problem}
        </p>
      )}
    </form>
  )
}

const TRY = ['Open Notepad', 'Search for the weather in Boston', 'Turn the volume down']

/** Ways to see SignOS work before signing to it. */
export function TryOne({ canPlayClips }: { canPlayClips: boolean }) {
  const [clips, setClips] = useState<{ id: string; title: string }[]>([])
  const [showClips, setShowClips] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const show = async () => {
    // The first ones are the ones that read well.
    setClips((await window.signos.listSampleClips()).slice(0, 4))
    setShowClips(true)
  }
  const play = async (id: string) => {
    const result = await window.signos.playSampleClip(id)
    setProblem(result.ok ? null : result.message)
  }

  return (
    <section className="try" aria-label="Try it without signing">
      <h3>{showClips ? 'Pick a clip. A generated avatar signs it to SignOS.' : 'Try one without signing'}</h3>
      <ul className="commands">
        {showClips
          ? clips.map((c) => (
              <li key={c.id}>
                <button type="button" className="command" onClick={() => void play(c.id)}>
                  {c.title}
                </button>
              </li>
            ))
          : TRY.map((s) => (
              <li key={s}>
                <button type="button" className="command" onClick={() => void window.signos.submitText(s)}>
                  {s}
                </button>
              </li>
            ))}
      </ul>
      {canPlayClips && (
        <button type="button" className="link" onClick={() => (showClips ? setShowClips(false) : void show())}>
          {showClips ? 'Back to commands' : 'Play a signed test clip'}
        </button>
      )}
      <div role="status">{problem && <p className="error">{problem}</p>}</div>
    </section>
  )
}

/** Sentences close to the one SignOS could not use. */
export function DidYouMean({ text, phrases, past }: { text: string; phrases: string[]; past: string[] }) {
  const [apps, setApps] = useState<string[] | null>(null)
  useEffect(() => {
    let alive = true
    void window.signos.listApps().then((list) => alive && setApps(list))
    return () => void (alive = false)
  }, [])
  if (!apps) return null
  const close = suggest(text, { apps, phrases, past })
  const list = close.length ? close : TRY

  return (
    <section className="try" aria-label="Other sentences">
      <h3>{close.length ? 'Did you mean' : 'SignOS understands sentences like these'}</h3>
      <ul className="commands">
        {list.map((s) => (
          <li key={s}>
            <button type="button" className="command" onClick={() => void window.signos.editTranscript(s)}>
              {s}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
