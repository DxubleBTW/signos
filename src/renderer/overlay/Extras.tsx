import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../common/Icon'
import { suggest } from '../lib/suggest'

/** Takes the place of the words in the bar. Esc puts them back. */
export function TypeCommand({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const id = useId()
  useEffect(() => field.current?.focus(), [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.replace(/\s+/g, ' ').trim()
    if (clean === '') return setProblem('Type a command first.')
    onClose()
    void window.signos.submitText(clean)
  }

  return (
    <form
      className="type-command"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.preventDefault()
        onClose()
      }}
    >
      <label htmlFor={`${id}-typed`}>Type a command</label>
      <div className="type-row">
        <input ref={field} id={`${id}-typed`} type="text" value={text} maxLength={500} autoComplete="off" placeholder="open Notepad" aria-describedby={problem ? `${id}-problem` : undefined} aria-invalid={problem ? true : undefined} onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="primary">
          Go
        </button>
        <button type="button" className="square" title="Close" onClick={onClose}>
          <Icon name="close" />
          <span className="sr-only">Close</span>
        </button>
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

function Commands({ list, icon, onPick }: { list: { id: string; title: string }[]; icon: 'hand' | 'play'; onPick: (id: string) => void }) {
  return (
    <ul className="commands">
      {list.map((c) => (
        <li key={c.id}>
          <button type="button" className="command" onClick={() => onPick(c.id)}>
            <Icon name={icon} />
            {c.title}
          </button>
        </li>
      ))}
    </ul>
  )
}
const lines = (list: readonly string[]) => list.map((s) => ({ id: s, title: s }))

/** Ways to see SignOS work before signing to it. */
export function TryOne({ canPlayClips, onPick }: { canPlayClips: boolean; onPick: () => void }) {
  const [clips, setClips] = useState<{ id: string; title: string }[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const heading = useId()

  // The first ones are the ones that read well.
  const show = async () => setClips((await window.signos.listSampleClips()).slice(0, 4))
  const play = async (id: string) => {
    const result = await window.signos.playSampleClip(id)
    if (result.ok) onPick()
    else setProblem(result.message)
  }

  return (
    <section className="try" aria-labelledby={heading}>
      <h2 id={heading}>{clips ? 'Pick a clip. A generated avatar signs it to SignOS.' : 'Try one without signing'}</h2>
      {clips ? (
        <Commands icon="play" list={clips} onPick={(id) => void play(id)} />
      ) : (
        <Commands
          icon="hand"
          list={lines(TRY)}
          onPick={(text) => {
            onPick()
            void window.signos.submitText(text)
          }}
        />
      )}
      {canPlayClips && (
        <button type="button" className="link" onClick={() => (clips ? setClips(null) : void show())}>
          {clips ? 'Back to commands' : 'Play a signed test clip'}
        </button>
      )}
      <div role="status">{problem && <p className="error">{problem}</p>}</div>
    </section>
  )
}

/** Sentences close to the one SignOS could not use. */
export function DidYouMean({ text, alike, phrases, past }: { text: string; alike: string[]; phrases: string[]; past: string[] }) {
  const [apps, setApps] = useState<string[] | null>(null)
  const heading = useId()
  useEffect(() => {
    let alive = true
    void window.signos.listApps().then((list) => alive && setApps(list))
    return () => void (alive = false)
  }, [])
  if (!apps) return null
  const close = [...new Set([...alike.map((s) => s.replace(/\.$/, '')), ...suggest(text, { apps, phrases, past })])].slice(0, 3)

  return (
    <section className="try" aria-labelledby={heading}>
      <h3 id={heading}>{close.length ? 'Did you mean' : 'SignOS understands sentences like these'}</h3>
      <Commands icon="hand" list={lines(close.length ? close : TRY)} onPick={(s) => void window.signos.editTranscript(s)} />
    </section>
  )
}
