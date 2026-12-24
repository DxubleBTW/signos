import { Button } from '@astryxdesign/core/Button'
import { useRef, useState } from 'react'
import { GROUPS } from '../data/sentences'
import { DOWNLOAD_URL } from '../links'
import { More } from '../More'

const list = (group: 'runs' | 'asks') => GROUPS[group].map((l) => l.sentence).join('. ') + '.'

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
      <figcaption>A practice copy. Try it here first.</figcaption>
    </figure>
  )
}

export function Install() {
  return (
    <section id="install" className="part install" aria-labelledby="install-title">
      <div>
        <h2 id="install-title" className="huge">
          Windows will warn you.
        </h2>
        <p className="lead">SignOS has no paid certificate. Press “More info”, then “Run anyway”.</p>
        <Button variant="primary" size="lg" label="Download for Windows" href={DOWNLOAD_URL} />
        <More title="What you need">
          <ul className="plain">
            <li>Windows 11, a webcam and an internet connection. The installer is 126 MB.</li>
            <li>The access code from the hackathon submission. Typed commands work without one.</li>
          </ul>
        </More>
        <More title="What you can sign">
          <ul className="plain">
            <li>{list('runs')}</li>
            <li>SignOS waits for your Yes before these: {list('asks')}</li>
          </ul>
        </More>
      </div>
      <SmartScreen />
    </section>
  )
}
