import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { defaultSettings } from '@shared/settings'
import { formatAccelerator, readHotkey } from '../lib/hotkey'

interface Props {
  value: string
  /** Saves the new accelerator. Returns the message to show. */
  onChange: (accelerator: string) => Promise<{ ok: boolean; message: string }>
}

/**
 * Records a new shortcut key. While recording, Tab moves on and Escape keeps the old key,
 * so keyboard users can always get out.
 */
export function HotkeyRecorder({ value, onChange }: Props) {
  const [recording, setRecording] = useState(false)
  const [preview, setPreview] = useState('')
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const backToButton = useRef(false)
  const id = useId()

  useEffect(() => {
    if (recording) inputRef.current?.focus()
    else if (backToButton.current) {
      backToButton.current = false
      buttonRef.current?.focus()
    }
  }, [recording])

  const stop = (focusButton: boolean) => {
    backToButton.current = focusButton
    setPreview('')
    setRecording(false)
  }

  const onKeyDown = async (e: KeyboardEvent<HTMLInputElement>) => {
    const step = readHotkey(e)
    if (step.kind === 'leave') {
      // Let Tab move focus as usual. Blur ends recording.
      setNote({ text: 'Kept the old shortcut key.', ok: true })
      return
    }
    e.preventDefault()
    switch (step.kind) {
      case 'cancel':
        setNote({ text: 'Kept the old shortcut key.', ok: true })
        stop(true)
        break
      case 'partial':
        setPreview(step.held.length ? `${formatAccelerator(step.held.join('+'))} + ...` : '')
        break
      case 'invalid':
        setPreview('')
        setNote({ text: step.message, ok: false })
        break
      case 'done': {
        stop(true)
        if (step.accelerator === value) {
          setNote({ text: 'That is already your shortcut key.', ok: true })
          return
        }
        const result = await onChange(step.accelerator)
        setNote({ text: result.ok ? `Saved. The shortcut key is now ${formatAccelerator(step.accelerator)}.` : result.message, ok: result.ok })
        break
      }
    }
  }

  const reset = async () => {
    const result = await onChange(defaultSettings.hotkey)
    setNote({
      text: result.ok ? `Saved. The shortcut key is now ${formatAccelerator(defaultSettings.hotkey)}.` : result.message,
      ok: result.ok
    })
  }

  return (
    <div className="hotkey stack">
      <p>
        Shortcut key: <strong className="hotkey-value">{formatAccelerator(value)}</strong>
      </p>
      <p className="muted">It starts and stops listening from any app.</p>
      {recording ? (
        <div className="field">
          <label htmlFor={`${id}-rec`}>New shortcut key</label>
          <input
            id={`${id}-rec`}
            ref={inputRef}
            type="text"
            readOnly
            className="hotkey-input"
            value={preview}
            placeholder="Press the keys now"
            aria-describedby={`${id}-help`}
            onKeyDown={(e) => void onKeyDown(e)}
            onBlur={() => {
              if (!backToButton.current) stop(false)
            }}
          />
          <p id={`${id}-help`} className="hint">
            Hold Ctrl, Alt or the Windows key and press a letter, a number or an F key. Press Esc to keep the old key.
            Press Tab to leave.
          </p>
        </div>
      ) : (
        <div className="row">
          <button
            type="button"
            ref={buttonRef}
            onClick={() => {
              setNote(null)
              setRecording(true)
            }}
          >
            Change shortcut key
          </button>
          {value !== defaultSettings.hotkey && (
            <button type="button" className="link" onClick={() => void reset()}>
              Go back to {formatAccelerator(defaultSettings.hotkey)}
            </button>
          )}
        </div>
      )}
      <div role="status">{note && <p className={note.ok ? undefined : 'error'}>{note.text}</p>}</div>
    </div>
  )
}
