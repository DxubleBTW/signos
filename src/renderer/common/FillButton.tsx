import { useMemo, type CSSProperties } from 'react'
import { Icon, type IconName } from './Icon'

interface FillProps {
  label: string
  icon?: IconName
  kind: 'yes' | 'no'
  /** From 0 to 1, while a thumb is held. */
  held: number
  /** The button fills by itself until this time. */
  timer?: { endsAt: number; seconds: number } | null
  onClick: () => void
  shortcut?: string
  /** The id of the question this answers. */
  describedBy?: string
}

/** A button that fills up while an answer is on its way. */
export function FillButton({ label, icon, kind, held, timer, onClick, shortcut, describedBy }: FillProps) {
  const { endsAt, seconds } = timer ?? { endsAt: null, seconds: 0 }
  // Worked out once for each timer. The browser moves it from there.
  const running = useMemo<CSSProperties>(
    () => (endsAt === null ? {} : { animationName: 'fill', animationDuration: `${seconds}s`, animationDelay: `${endsAt - Date.now() - seconds * 1000}ms` }),
    [endsAt, seconds]
  )
  return (
    <button type="button" className={`answer answer-${kind}`} data-held={held > 0} aria-keyshortcuts={shortcut} aria-describedby={describedBy} onClick={onClick}>
      {/* A new key starts the animation again for a new timer. */}
      <span key={endsAt ?? 'still'} className="answer-fill" style={held > 0 ? { transform: `scaleX(${held})` } : running} aria-hidden="true" />
      {icon && <Icon name={icon} />}
      {label}
    </button>
  )
}
