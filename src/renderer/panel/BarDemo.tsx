import { useEffect, useState } from 'react'
import { calm } from '../common/hooks'
import { Icon } from '../common/Icon'

const STEP_MS = [1500, 500, 1700, 2600, 1900]

/** A small drawing of a desktop where the bar reads a sentence, asks, and closes a window. */
export function BarDemo() {
  // With less motion it holds still on the question.
  const [at, setAt] = useState(calm() ? 3 : 0)
  useEffect(() => {
    if (calm()) return
    const t = setTimeout(() => setAt((at + 1) % STEP_MS.length), STEP_MS[at])
    return () => clearTimeout(t)
  }, [at])

  return (
    <div className="demo" aria-hidden="true" data-at={at}>
      <div className="demo-window">
        <p>Notepad</p>
        <i />
        <i />
        <i />
      </div>
      <div className="demo-card">
        <div className="demo-question">
          <div>
            <strong>Close Notepad?</strong>
            <span>
              <b>
                <Icon name="check" /> Yes, close it
              </b>
              <em>No</em>
            </span>
          </div>
        </div>
        <div className="demo-bar">
          <span className="stage-tile" data-busy={at < 3}>
            <Icon name={at === 4 ? 'check' : 'hand'} />
          </span>
          <strong>{at === 4 ? 'Closed Notepad.' : ['Sign a command.', 'close', 'close notepad', 'close notepad'][at]}</strong>
        </div>
      </div>
    </div>
  )
}
