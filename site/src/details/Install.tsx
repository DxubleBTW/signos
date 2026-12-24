import { Button } from '@astryxdesign/core/Button'
import { useRef, useState } from 'react'
import { DOWNLOAD_URL } from '../links'

function SmartScreen() {
  const [at, setAt] = useState<'warning' | 'more' | 'ran'>('warning')
  const box = useRef<HTMLDivElement>(null)
  const go = (next: typeof at) => {
    setAt(next)
    box.current?.focus({ preventScroll: true })
  }
  return (
    <figure className="smart">
      <div ref={box} tabIndex={-1} className="smart-box" role="group" aria-label="Practice copy of the Windows message">
        {at === 'ran' ? (
          <>
            <p className="smart-title">That is all</p>
            <p>On your PC, the SignOS installer opens now.</p>
            <div className="smart-buttons">
              <button type="button" onClick={() => go('warning')}>
                Start over
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="smart-title">Windows protected your PC</p>
            <p>Microsoft Defender SmartScreen prevented an unrecognized app from starting. Running this app might put your PC at risk.</p>
            {at === 'more' ? (
              <p className="smart-more">
                App: SignOS-Setup-1.0.0.exe
                <br />
                Publisher: Unknown publisher
              </p>
            ) : (
              <button type="button" className="smart-link" onClick={() => go('more')}>
                More info
              </button>
            )}
            <div className="smart-buttons">
              {at === 'more' && (
                <button type="button" onClick={() => go('ran')}>
                  Run anyway
                </button>
              )}
              <span>Don’t run</span>
            </div>
          </>
        )}
      </div>
      <figcaption>A practice copy. Press “More info” here first.</figcaption>
    </figure>
  )
}

export function Install() {
  return (
    <section id="install" className="part install" aria-labelledby="install-title">
      <div>
        <h2 id="install-title" className="part-title">
          Windows will warn you when you install it
        </h2>
        <ol className="steps">
          <li>
            <h3>Download the installer</h3>
            <p>124 MB, for Windows 11. You also need a webcam and an internet connection.</p>
            <Button variant="primary" size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
          </li>
          <li>
            <h3>Press “More info”, then “Run anyway”</h3>
            <p>Windows warns because SignOS is not signed with a paid certificate.</p>
          </li>
          <li>
            <h3>Practice with your hands</h3>
            <p>Practice runs nothing on your PC.</p>
          </li>
          <li>
            <h3>Enter your access code</h3>
            <p>The code is in the hackathon submission. Typed commands work without one.</p>
          </li>
        </ol>
      </div>
      <SmartScreen />
    </section>
  )
}
