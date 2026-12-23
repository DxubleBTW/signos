import { useId, useState, type FormEvent } from 'react'
import type { OverlayView } from '../lib/viewModel'

function TypeCommand() {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const id = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const clean = text.replace(/\s+/g, ' ').trim()
    if (clean === '') {
      setProblem('Type a command first.')
      return
    }
    setProblem(null)
    setText('')
    void window.signos.submitText(clean)
  }

  return (
    <form className="type-command" onSubmit={submit}>
      <label htmlFor={`${id}-typed`}>Type a command instead</label>
      <div className="type-row">
        <input
          id={`${id}-typed`}
          type="text"
          value={text}
          maxLength={500}
          autoComplete="off"
          aria-describedby={problem ? `${id}-problem` : undefined}
          aria-invalid={problem ? true : undefined}
          onChange={(e) => setText(e.target.value)}
        />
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

interface Props {
  view: OverlayView
  canUndo: boolean
}

/** The second set of controls under the main content. The main action of each phase is above. */
export function Controls({ view, canUndo }: Props) {
  const [undoMessage, setUndoMessage] = useState<{ text: string; ok: boolean } | null>(null)

  const undo = async () => {
    const result = await window.signos.undo()
    setUndoMessage({ text: result.message, ok: result.ok })
  }

  const showSentence = view.sentenceButton && !view.sentenceButtonMain
  // In idle, and when the fix is "Try again", the big button above already starts listening.
  const showStart = view.showStart && view.phase !== 'idle' && view.fix?.kind !== 'retry'
  const anyButton = showSentence || showStart || view.showStop || canUndo

  return (
    <section className="controls" aria-label="More controls">
      {anyButton && (
        <div className="row">
          {showSentence && (
            <button
              type="button"
              onClick={() =>
                void (view.sentenceButton === 'end' ? window.signos.endSentence() : window.signos.startSentence())
              }
            >
              {view.sentenceButton === 'end' ? 'End sentence' : 'Start sentence'}
            </button>
          )}
          {showStart && (
            <button type="button" onClick={() => void window.signos.startListening()}>
              Start listening
            </button>
          )}
          {view.showStop && (
            <button type="button" onClick={() => void window.signos.stopListening()}>
              Stop listening
            </button>
          )}
          {canUndo && (
            <button type="button" onClick={() => void undo()}>
              Undo last action
            </button>
          )}
        </div>
      )}
      <div role="status">{undoMessage && <p className={undoMessage.ok ? undefined : 'error'}>{undoMessage.text}</p>}</div>
      <TypeCommand />
    </section>
  )
}
