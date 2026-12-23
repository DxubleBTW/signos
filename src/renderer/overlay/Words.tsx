import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Icon } from '../common/Icon'
import type { WordsView } from '../lib/viewModel'

interface Props {
  words: WordsView
  editing: boolean
  onEditingChange: (editing: boolean) => void
  /** Show "Send this correction to Sign-Speak". */
  offerFeedback: boolean
}

const tidy = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The words SignOS read. They arrive one by one, and one click on a word changes just that word. */
export function Words({ words, editing, onEditingChange, offerFeedback }: Props) {
  /** The word being changed, or null for the whole sentence. */
  const [at, setAt] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; message: string; ok: boolean } | null>(null)
  const [sending, setSending] = useState(false)
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const id = useId()
  const parts = tidy(words.text).split(' ').filter(Boolean)

  useEffect(() => {
    if (editing) field.current?.select()
  }, [editing, at])

  const start = (word: number | null) => {
    void window.signos.holdAutoRun()
    setAt(word)
    setDraft(word === null ? words.text : parts[word]!)
    setProblem(null)
    onEditingChange(true)
  }

  const stop = () => {
    onEditingChange(false)
    requestAnimationFrame(() => editButton.current?.focus())
  }

  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    const text = tidy(at === null ? draft : parts.map((w, i) => (i === at ? draft : w)).join(' '))
    if (text === '') {
      setProblem('Type some words first, or keep the old ones.')
      field.current?.focus()
      return
    }
    if (text === tidy(words.text)) return stop()
    onEditingChange(false)
    void window.signos.editTranscript(text)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      // The words are one sentence. Enter uses them instead of adding a line.
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      // Escape stops editing here. It must not also mean No for the action.
      e.preventDefault()
      e.stopPropagation()
      stop()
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
      <form className="words-block" onSubmit={submit}>
        {at === null ? (
          <>
            <label htmlFor={`${id}-field`}>Change the words</label>
            <textarea id={`${id}-field`} ref={field} className="words-field" rows={2} maxLength={500} spellCheck value={draft} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} />
          </>
        ) : (
          <>
            <label htmlFor={`${id}-field`}>Change this word</label>
            <p className="words" data-final="true">
              {parts.slice(0, at).join(' ')}{' '}
              <input id={`${id}-field`} ref={field} type="text" className="word-field" style={{ width: `${Math.max(3, draft.length + 1)}ch` }} maxLength={100} value={draft} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-problem` : undefined} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKeyDown} />{' '}
              {parts.slice(at + 1).join(' ')}
            </p>
          </>
        )}
        {problem && (
          <p id={`${id}-problem`} className="error">
            {problem}
          </p>
        )}
        <div className="row">
          <button type="submit" className="primary">
            Use these words
          </button>
          <button type="button" onClick={stop}>
            Keep the old words
          </button>
        </div>
      </form>
    )
  }

  const sent = feedback?.text === words.text ? feedback : null

  return (
    <div className="words-block">
      {parts.length > 0 && (
        <p className="words" data-final={words.final} data-editable={words.editable}>
          {words.editable && <span className="words-label">{words.label}: </span>}
          {parts.map((word, i) => (
            // The key holds the word, so a word that changes comes in again.
            <span key={`${i} ${word}`}>
              {/* Mouse only. With the keyboard, "Change the words" does the same for the whole sentence. */}
              <span className="word" title={words.editable ? 'Click to change this word' : undefined} onClick={words.editable ? () => start(i) : undefined}>
                {word}
              </span>{' '}
            </span>
          ))}
        </p>
      )}
      {words.editable && (
        <div className="row links">
          <button type="button" className="link" ref={editButton} onClick={() => start(null)}>
            <Icon name="pencil" /> Change the words
          </button>
          {offerFeedback && !sent?.ok && (
            <button type="button" className="link" onClick={() => void sendFeedback()} disabled={sending}>
              {sending ? 'Sending' : 'Send this correction to Sign-Speak'}
            </button>
          )}
        </div>
      )}
      <div role="status">{sent && <p className={sent.ok ? undefined : 'error'}>{sent.message}</p>}</div>
    </div>
  )
}
