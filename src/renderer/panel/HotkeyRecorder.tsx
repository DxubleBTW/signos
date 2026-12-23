import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { defaultSettings } from '@shared/settings'
import { formatAccelerator, readHotkey } from '../lib/hotkey'

/** The keys of a shortcut, drawn as keys. `down`: these are being pressed. */
export function Keys({ accelerator, down = false }: { accelerator: string; down?: boolean }) {
  return (
    <span className="keys" data-down={down}>
      {formatAccelerator(accelerator)
        .split(' + ')
        .map((k) => (
          <kbd key={k}>{k}</kbd>
        ))}
    </span>
  )
}

const heldKeys = (e: KeyboardEvent) => [e.ctrlKey && 'Control', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean).join('+')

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

  // Or pressing the old keys would start listening.
  useEffect(() => {
    if (!recording) return
    void window.signos.pauseHotkey(true)
    return () => void window.signos.pauseHotkey(false)
  }, [recording])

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
        setPreview(step.held.join('+'))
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
      {!recording && (
        <p>
          <span className="sr-only">Shortcut key: </span>
          <Keys accelerator={value} />
        </p>
      )}
      {recording ? (
        <div className="field">
          <label htmlFor={`${id}-rec`}>Press the new keys now</label>
          <div className="hotkey-input">
            {preview ? <Keys accelerator={preview} down /> : <span className="muted">Waiting for keys</span>}
            <input
              id={`${id}-rec`}
              ref={inputRef}
              type="text"
              readOnly
              value={preview ? formatAccelerator(preview) : ''}
              aria-describedby={`${id}-help`}
              onKeyDown={(e) => void onKeyDown(e)}
              onKeyUp={(e) => setPreview(heldKeys(e))}
              onBlur={() => {
                if (!backToButton.current) stop(false)
              }}
            />
          </div>
          <p id={`${id}-help`} className="hint">
            Hold Ctrl, Alt or the Windows key, then press a letter, a number or an F key. Esc keeps the old keys.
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
