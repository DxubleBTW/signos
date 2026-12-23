import { useEffect, useId, useState, type FormEvent } from 'react'
import type { AccessStatus } from '@shared/api'

export function AccessCode() {
  const [access, setAccess] = useState<AccessStatus | null>(null)
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const id = useId()

  useEffect(() => {
    void window.signos.getAccess().then(setAccess)
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const clean = code.trim()
    if (clean === '') {
      setResult({ ok: false, message: 'Type your access code first.' })
      return
    }
    setBusy(true)
    try {
      const r = await window.signos.setAccessCode(clean)
      setResult(r)
      if (r.ok) {
        setCode('')
        setAccess(await window.signos.getAccess())
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      {access && (
        <p>
          {access.hasCode
            ? 'You have an access code saved.'
            : 'You have no access code yet. Without one, SignOS cannot read signs. You can still type commands.'}
          {access.hasCode && access.sessionsLeftToday !== null && (
            <> Sessions left today: {access.sessionsLeftToday}.</>
          )}
        </p>
      )}
      <form className="stack" onSubmit={(e) => void submit(e)}>
        <div className="field">
          <label htmlFor={`${id}-code`}>{access?.hasCode ? 'New access code' : 'Access code'}</label>
          <input
            id={`${id}-code`}
            type="text"
            value={code}
            autoComplete="off"
            spellCheck={false}
            maxLength={200}
            aria-describedby={`${id}-hint`}
            aria-invalid={result && !result.ok ? true : undefined}
            onChange={(e) => setCode(e.target.value)}
          />
          <p id={`${id}-hint`} className="hint">
            The SignOS team gives you this code. SignOS checks it, then keeps it encrypted on this computer.
          </p>
        </div>
        <div className="row">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Checking the code' : 'Check and save the code'}
          </button>
        </div>
      </form>
      <div role="status">{result && <p className={result.ok ? undefined : 'error'}>{result.message}</p>}</div>
    </div>
  )
}
