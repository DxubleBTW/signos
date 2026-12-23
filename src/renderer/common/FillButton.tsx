import { useMemo, type CSSProperties } from 'react'

interface FillProps {
  label: string
  name: string
  kind: 'yes' | 'no'
  /** From 0 to 1, while a thumb is held. */
  held: number
  /** The button fills by itself until this time. */
  timer?: { endsAt: number; seconds: number } | null
  onClick: () => void
  shortcut?: string
}

/** A button that fills up, and swells, while an answer is on its way. The word is drawn twice, so it stays readable on both colors. */
export function FillButton({ label, name, kind, held, timer, onClick, shortcut }: FillProps) {
  const { endsAt, seconds } = timer ?? { endsAt: null, seconds: 0 }
  // Worked out once for each timer. The browser moves it from there.
  const running = useMemo<CSSProperties>(
    () => (endsAt === null ? {} : { animationName: 'fill', animationDuration: `${seconds}s`, animationDelay: `${endsAt - Date.now() - seconds * 1000}ms` }),
    [endsAt, seconds]
  )
  const style = held > 0 ? { clipPath: `inset(0 ${100 - held * 100}% 0 0)` } : running
  return (
    <button
      type="button"
      className={`answer answer-${kind}`}
      data-held={held > 0}
      style={held > 0 ? { scale: String(1 + held * 0.07) } : undefined}
      aria-label={name}
      aria-keyshortcuts={shortcut}
      onClick={onClick}
    >
      {label}
      {/* A new key starts the animation again for a new timer. */}
      <span key={endsAt ?? 'still'} className="answer-fill" style={style} aria-hidden="true">
        {label}
      </span>
    </button>
  )
}
