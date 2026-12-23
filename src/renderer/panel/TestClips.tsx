import { useEffect, useState } from 'react'
import type { Result } from '@shared/api'

export function TestClips({ compact = false }: { compact?: boolean }) {
  const [clips, setClips] = useState<{ id: string; title: string }[] | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    void window.signos.listSampleClips().then(setClips)
  }, [])

  const run = async (fn: () => Promise<Result | void>) => {
    setBusy(true)
    try {
      const r = await fn()
      setResult(r ?? { ok: true, message: 'SignOS is using the camera again.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <p>
        Sample clips are made by a computer. They are not a real person signing. While one plays, the SignOS window shows
        the words "Synthetic test clip".
      </p>
      {clips === null ? (
        <p className="muted">Loading the sample clips.</p>
      ) : clips.length === 0 ? (
        <p className="muted">There are no sample clips in this copy of SignOS.</p>
      ) : (
        <ul className="clip-list">
          {clips.map((c) => (
            <li key={c.id}>
              <span>{c.title}</span>
              <button type="button" disabled={busy} onClick={() => void run(() => window.signos.playSampleClip(c.id))}>
                Play<span className="sr-only"> {c.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!compact && (
        <div className="row">
          <button type="button" disabled={busy} onClick={() => void run(() => window.signos.chooseTestClip())}>
            Choose a video file
          </button>
          <button type="button" disabled={busy} onClick={() => void run(() => window.signos.useCamera())}>
            Use the camera again
          </button>
        </div>
      )}
      <div role="status">{result && <p className={result.ok ? undefined : 'error'}>{result.message}</p>}</div>
    </div>
  )
}
