import { useEffect, type ReactNode } from 'react'
import { FillButton } from '../common/FillButton'
import { useNow } from '../common/hooks'
import { Icon } from '../common/Icon'
import { useThumb } from '../common/useHands'
import { countdown, type DecisionView } from '../lib/viewModel'

interface Props {
  decision: DecisionView
  autoRunAt: number | null
  autoRunSeconds: number
  /** A thumb can answer. Off while a test clip plays: the hands in it are not the user's. */
  thumbs: boolean
  /** The id of the question. */
  describedBy: string
  /** The user's own picture, at the end of the row. */
  children: ReactNode
}

export function Answers({ decision, autoRunAt, autoRunSeconds, thumbs, describedBy, children }: Props) {
  const held = useThumb(thumbs, decision.id, (answer, id) => void (answer === 'up' ? window.signos.confirm(id) : window.signos.cancel()))
  const now = useNow(autoRunAt !== null)
  const left = countdown(autoRunAt, now, autoRunSeconds)

  // Someone who is answering should not be overtaken by the timer.
  const answering = held.answer !== null
  useEffect(() => {
    if (answering) void window.signos.holdAutoRun()
  }, [answering])

  return (
    <div className="answers">
      <div className="answers-row">
        <FillButton
          kind="yes"
          icon="check"
          label={decision.yes}
          held={held.answer === 'up' ? held.progress : 0}
          timer={autoRunAt === null ? null : { endsAt: autoRunAt, seconds: autoRunSeconds }}
          onClick={() => void window.signos.confirm(decision.id)}
          describedBy={describedBy}
        />
        <FillButton kind="no" label="No" held={held.answer === 'down' ? held.progress : 0} onClick={() => void window.signos.cancel()} shortcut="Escape" />
        {children}
      </div>
      <div className="answers-note">
        {left ? (
          <p>
            {left.secondsLeft > 0 ? `Runs in ${left.secondsLeft} ${left.secondsLeft === 1 ? 'second' : 'seconds'}.` : 'Running now.'}{' '}
            <button type="button" className="link" onClick={() => void window.signos.holdAutoRun()}>
              Stop the timer
            </button>
          </p>
        ) : (
          <p>{decision.kind === 'confirm' ? 'Only runs if you answer Yes.' : 'Waits for your answer.'}</p>
        )}
        {thumbs ? (
          <p className="ways">
            <Icon name="up" />
            <Icon name="down" /> Hold a thumb up or down, or sign it.
          </p>
        ) : (
          <p className="ways">
            <kbd>Esc</kbd> is No
          </p>
        )}
      </div>
    </div>
  )
}
