import { useNow } from '../common/hooks'
import { countdown, type DecisionView } from '../lib/viewModel'

function Countdown({ autoRunAt, autoRunSeconds }: { autoRunAt: number | null; autoRunSeconds: number }) {
  const now = useNow(autoRunAt !== null)
  const c = countdown(autoRunAt, now, autoRunSeconds)

  if (!c) {
    return <p className="countdown-text">It waits for your Yes.</p>
  }

  // Not a live region: screen readers hear the time once, in the phase announcement.
  return (
    <div className="countdown">
      <p className="countdown-text">
        {c.secondsLeft > 0
          ? `Runs by itself in ${c.secondsLeft} ${c.secondsLeft === 1 ? 'second' : 'seconds'}.`
          : 'Running now.'}
      </p>
      <div className="countdown-bar" aria-hidden="true">
        <div className="countdown-fill" style={{ width: `${Math.round(c.fraction * 100)}%` }} />
      </div>
    </div>
  )
}

/** Under Yes and No, so the answers stay in view in a small window. */
function TimerControls() {
  return (
    <div className="row">
      <button type="button" onClick={() => void window.signos.holdAutoRun()}>
        Stop the timer
      </button>
      <button type="button" className="link" onClick={() => void window.signos.openPanel('settings')}>
        Change the wait time
      </button>
    </div>
  )
}

interface Props {
  decision: DecisionView
  message: string | null
  autoRunAt: number | null
  autoRunSeconds: number
  /** Hide Yes and No while the words are being changed, because they answer the old words. */
  editing: boolean
  listening: boolean
}

export function Decision({ decision, message, autoRunAt, autoRunSeconds, editing, listening }: Props) {
  return (
    <div className="decision">
      {decision.warnings.length > 0 && (
        <ul className="warnings">
          {decision.warnings.map((w) => (
            <li key={w}>
              <strong>Warning:</strong> {w}
            </li>
          ))}
        </ul>
      )}
      {decision.note && <p className="muted">{decision.note}</p>}
      {decision.goesTo && (
        <p className="goes-to">
          <strong>Goes to:</strong> {decision.goesTo}
        </p>
      )}
      {message && <p className="answer-note">{message}</p>}

      {editing ? (
        <p className="muted">Yes and No come back when you finish changing the words.</p>
      ) : (
        <>
          {decision.kind === 'review' && <Countdown autoRunAt={autoRunAt} autoRunSeconds={autoRunSeconds} />}
          {decision.kind === 'confirm' && <p className="countdown-text">This only runs if you choose Yes.</p>}
          <div className="answers">
            {/* Never focused by default. Focus goes to the heading when the question appears. */}
            <button type="button" className="primary big" onClick={() => void window.signos.confirm()}>
              {decision.yesLabel}
            </button>
            <button
              type="button"
              className="big"
              aria-keyshortcuts="Escape"
              onClick={() => void window.signos.cancel()}
            >
              {decision.noLabel}
            </button>
          </div>
          {decision.kind === 'review' && autoRunAt !== null && <TimerControls />}
          <p className="muted">{listening ? 'You can also sign yes or no. Esc means No.' : 'Esc means No.'}</p>
        </>
      )}
    </div>
  )
}
