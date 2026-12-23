import { useEffect } from 'react'
import { FillButton } from '../common/FillButton'
import { useNow } from '../common/hooks'
import { useThumb } from '../common/useHands'
import { countdown, type DecisionView } from '../lib/viewModel'

interface Props {
  decision: DecisionView
  autoRunAt: number | null
  autoRunSeconds: number
  /** A thumb can answer. Off while a test clip plays: the hands in it are not the user's. */
  thumbs: boolean
}

export function Answers({ decision, autoRunAt, autoRunSeconds, thumbs }: Props) {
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
          label="Yes"
          name={decision.yesLabel}
          held={held.answer === 'up' ? held.progress : 0}
          timer={autoRunAt === null ? null : { endsAt: autoRunAt, seconds: autoRunSeconds }}
          onClick={() => void window.signos.confirm(decision.id)}
        />
        <FillButton
          kind="no"
          label="No"
          name={decision.noLabel}
          held={held.answer === 'down' ? held.progress : 0}
          onClick={() => void window.signos.cancel()}
          shortcut="Escape"
        />
      </div>
      <div className="answers-note">
        {left ? (
          <>
            <p>{left.secondsLeft > 0 ? `Runs in ${left.secondsLeft} ${left.secondsLeft === 1 ? 'second' : 'seconds'}.` : 'Running now.'}</p>
            <button type="button" className="link" onClick={() => void window.signos.holdAutoRun()}>
              Stop the timer
            </button>
          </>
        ) : (
          <p>{decision.kind === 'confirm' ? 'This only runs if you answer Yes.' : 'It waits for your answer.'}</p>
        )}
      </div>
      <p className="muted answers-ways">{thumbs ? 'Or hold a thumb up or down, or sign the answer.' : 'Press Esc for No.'}</p>
    </div>
  )
}
