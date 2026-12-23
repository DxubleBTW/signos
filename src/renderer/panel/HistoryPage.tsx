import { useRef, useState } from 'react'
import type { AppState, HistoryEntry } from '@shared/state'
import { formatWhen } from '../lib/format'

const OUTCOME: Record<HistoryEntry['outcome'], string> = {
  done: 'Done',
  cancelled: 'Cancelled',
  failed: 'Did not work',
  undone: 'Undone'
}

export function HistoryPage({ state }: { state: AppState }) {
  const [confirmClear, setConfirmClear] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const clearRef = useRef<HTMLButtonElement>(null)
  const entries = [...state.history].sort((a, b) => b.at - a.at)
  const now = Date.now()

  const undo = async () => {
    const r = await window.signos.undo()
    setNote({ ok: r.ok, text: r.message })
  }

  const again = async (e: HistoryEntry) => {
    await window.signos.submitText(e.sentence)
    setNote({ ok: true, text: `SignOS is reading "${e.sentence}" again. Look at the bar at the bottom of your screen.` })
  }

  const clear = async () => {
    await window.signos.clearHistory()
    setConfirmClear(false)
    setNote({ ok: true, text: 'History cleared.' })
  }

  return (
    <div className="stack page-sections">
      <section aria-labelledby="h-list" className="stack">
        <h2 id="h-list">{entries.length === 0 ? 'Nothing here yet' : 'What SignOS did, newest first'}</h2>
        <div role="status">{note && <p className={note.ok ? undefined : 'error'}>{note.text}</p>}</div>
        {entries.length === 0 ? (
          <p>
            Sign or type a command, and it shows here. <a href="#/onboarding">Try one now</a>
          </p>
        ) : (
          <ol className="item-list history">
            {entries.map((e) => (
              <li key={e.id}>
                <div className="item-text">
                  <p className="muted">
                    <time dateTime={new Date(e.at).toISOString()}>{formatWhen(e.at, now)}</time>
                  </p>
                  <p className="item-title">{e.title}</p>
                  <p>
                    <span className="muted">Your words: </span>"{e.sentence}"
                  </p>
                  <p>
                    <strong className={e.outcome === 'failed' ? 'outcome-failed' : undefined}>{OUTCOME[e.outcome]}.</strong>
                    {e.message && <> {e.message}</>}
                  </p>
                </div>
                <div className="row">
                  {e.canUndo && (
                    <button type="button" onClick={() => void undo()}>
                      Undo<span className="sr-only"> {e.title}</span>
                    </button>
                  )}
                  <button type="button" onClick={() => void again(e)}>
                    Do it again<span className="sr-only">: {e.title}</span>
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {entries.length > 0 && (
        <section className="stack">
          {confirmClear ? (
            <div className="item-confirm">
              <p>Clear all history? You cannot get it back.</p>
              <div className="row">
                <button type="button" className="danger" onClick={() => void clear()}>
                  Clear history
                </button>
                <button
                  type="button"
                  autoFocus
                  onClick={() => {
                    setConfirmClear(false)
                    requestAnimationFrame(() => clearRef.current?.focus())
                  }}
                >
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <div className="row">
              <button ref={clearRef} type="button" onClick={() => setConfirmClear(true)}>
                Clear history
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
