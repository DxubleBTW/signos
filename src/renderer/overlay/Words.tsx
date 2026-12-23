import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { WordsView } from '../lib/viewModel'

interface Props {
  words: WordsView
  editing: boolean
  onEditingChange: (editing: boolean) => void
  /** Show "Send this correction to Sign-Speak". */
  offerFeedback: boolean
}

/** The words SignOS read. The biggest thing on screen. Editable in place when final. */
export function Words({ words, editing, onEditingChange, offerFeedback }: Props) {
  const [draft, setDraft] = useState(words.text)
  const [problem, setProblem] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; message: string; ok: boolean } | null>(null)
  const [sending, setSending] = useState(false)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const editButtonRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const id = useId()

  useEffect(() => {
    if (editing) {
      setDraft(words.text)
      setProblem(null)
      fieldRef.current?.focus()
    } else if (returnFocus.current) {
      returnFocus.current = false
      editButtonRef.current?.focus()
    }
    // Only when editing starts or stops, not on every new state.
  }, [editing])

  const stopEditing = () => {
    returnFocus.current = true
    onEditingChange(false)
  }

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const text = draft.replace(/\s+/g, ' ').trim()
    if (text === '') {
      setProblem('Type some words first, or press Keep the old words.')
      fieldRef.current?.focus()
      return
    }
    onEditingChange(false)
    if (text !== words.text.trim()) void window.signos.editTranscript(text)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter') {
      // The words are one sentence. Enter uses them instead of adding a line.
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      // Escape stops editing here. It must not also mean No for the action.
      e.preventDefault()
      e.stopPropagation()
      stopEditing()
    }
  }

  const sendFeedback = async () => {
    setSending(true)
    try {
      const result = await window.signos.sendFeedback(words.text)
      setFeedback({ text: words.text, message: result.message, ok: result.ok })
    } finally {
      setSending(false)
    }
  }

  if (editing) {
    return (
      <form className="words-edit" onSubmit={submit} aria-label="Change the words">
        <label htmlFor={`${id}-field`}>Change the words</label>
        <textarea
          id={`${id}-field`}
          ref={fieldRef}
          className="words-field"
          rows={2}
          maxLength={500}
          spellCheck
          value={draft}
          aria-describedby={`${id}-hint${problem ? ` ${id}-problem` : ''}`}
          aria-invalid={problem ? true : undefined}
          onFocus={() => void window.signos.holdAutoRun()}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {problem && (
          <p id={`${id}-problem`} className="error">
            {problem}
          </p>
        )}
        <p id={`${id}-hint`} className="muted">
          Press Enter to use these words. Press Esc to stop. Nothing runs until you see the new action.
        </p>
        <div className="row">
          <button type="submit" className="primary">
            Use these words
          </button>
          <button type="button" onClick={stopEditing}>
            Keep the old words
          </button>
        </div>
      </form>
    )
  }

  const feedbackForThese = feedback && feedback.text === words.text ? feedback : null

  return (
    <div className="words-block">
      <p className="words-label">
        {words.label}
      </p>
      {words.text.trim() === '' ? (
        <p className="words words-empty">Waiting for words</p>
      ) : (
        <p className="words" data-final={words.final}>
          {words.text}
          {!words.final && <span className="sr-only"> (may change)</span>}
        </p>
      )}
      {words.editable && (
        <div className="row">
          <button
            type="button"
            ref={editButtonRef}
            onClick={() => {
              void window.signos.holdAutoRun()
              onEditingChange(true)
            }}
          >
            Change the words
          </button>
          {offerFeedback && !feedbackForThese?.ok && (
            <button type="button" onClick={() => void sendFeedback()} disabled={sending}>
              {sending ? 'Sending' : 'Send this correction to Sign-Speak'}
            </button>
          )}
        </div>
      )}
      <div role="status" className="feedback-result">
        {feedbackForThese && <p className={feedbackForThese.ok ? undefined : 'error'}>{feedbackForThese.message}</p>}
      </div>
    </div>
  )
}
