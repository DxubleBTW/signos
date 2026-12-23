import { useEffect, useRef, useState } from 'react'
import type { AppState } from '@shared/state'
import type { Settings } from '@shared/settings'
import { useAppState, useAppearance, useSettings } from '../common/hooks'
import { LiveRegion } from '../common/LiveRegion'
import { EXAMPLE_SENTENCES, overlayView, type OverlayView } from '../lib/viewModel'
import { Controls } from './Controls'
import { Decision } from './Decision'
import { VideoArea } from './VideoArea'
import { Words } from './Words'

export function OverlayApp() {
  const state = useAppState()
  const settings = useSettings()
  useAppearance(settings)

  if (!state || !settings) {
    return (
      <div className="overlay" data-frame="off">
        <p className="overlay-loading">Starting SignOS.</p>
      </div>
    )
  }
  return <OverlayScreen state={state} settings={settings} />
}

/** Phases where the words come before the heading. In the others the result or problem comes first. */
const WORDS_FIRST = new Set(['signing', 'finishing', 'thinking', 'review', 'confirm', 'running'])

function runFix(kind: NonNullable<OverlayView['fix']>['kind']): void {
  if (kind === 'retry') void window.signos.startListening()
  else if (kind === 'camera_permission') void window.signos.openCameraSettings()
  else void window.signos.openPanel('settings')
}

export function OverlayScreen({ state, settings }: { state: AppState; settings: Settings }) {
  const view = overlayView(state, {
    handsFree: settings.handsFree,
    avatarOn: settings.avatarOn,
    hotkey: settings.hotkey,
    autoRunSeconds: settings.autoRunSeconds
  })
  const [editing, setEditing] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  // A new phase ends any edit in progress.
  useEffect(() => setEditing(false), [state.phase])

  // When the control that had focus disappears, put focus on the new heading, never on Yes.
  useEffect(() => {
    if (!document.hasFocus()) return
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    headingRef.current?.focus({ preventScroll: false })
  }, [state.phase])

  // Esc means No while a question is shown.
  useEffect(() => {
    if (state.phase !== 'review' && state.phase !== 'confirm') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      void window.signos.cancel()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [state.phase])

  const t = state.transcript
  const offerFeedback = Boolean(settings.sendFeedback && t?.edited && t.canSendFeedback)

  const words = view.words && (
    <Words words={view.words} editing={editing} onEditingChange={setEditing} offerFeedback={offerFeedback} />
  )

  const heading = (
    <div className="phase-heading">
      {view.message && view.phase !== 'review' && view.phase !== 'confirm' && (
        <p className="message">{view.message}</p>
      )}
      <h2 ref={headingRef} tabIndex={-1} className={view.decision ? 'question' : undefined}>
        {view.heading}
      </h2>
      {view.detail && <p className="muted">{view.detail}</p>}
    </div>
  )

  return (
    <div className="overlay" data-frame={view.frame}>
      <header className="bar" data-frame={view.frame}>
        <h1 className="status">
          <span className="sr-only">SignOS: </span>
          {view.status}
        </h1>
        <div className="bar-buttons">
          <button type="button" onClick={() => void window.signos.openPanel('settings')}>
            Settings
          </button>
          <button type="button" onClick={() => void window.signos.hideOverlay()}>
            Hide
          </button>
        </div>
      </header>

      <main className="body">
        {view.modeNote && (
          <div className="mode-note">
            <p>{view.modeNote}</p>
            {view.needsAccessCode && view.phase !== 'idle' && (
              <button type="button" className="link" onClick={() => void window.signos.openPanel('settings')}>
                Add an access code
              </button>
            )}
          </div>
        )}

        <VideoArea
          layout={view.video}
          mirrorCamera={view.mirrorCamera}
          inputLabel={view.videoLabel}
          usingClip={state.source === 'clip'}
        />

        {WORDS_FIRST.has(view.phase) ? (
          <>
            {words}
            {heading}
          </>
        ) : (
          <>
            {heading}
            {words}
          </>
        )}

        {view.phase === 'idle' && view.showStart && (
          <button type="button" className="primary big" onClick={() => void window.signos.startListening()}>
            Start listening
          </button>
        )}

        {view.phase === 'idle' && view.needsAccessCode && (
          <button type="button" className="primary big" onClick={() => void window.signos.openPanel('settings')}>
            Add an access code
          </button>
        )}

        {view.sentenceButton && view.sentenceButtonMain && (
          <button
            type="button"
            className="primary big"
            onClick={() =>
              void (view.sentenceButton === 'end' ? window.signos.endSentence() : window.signos.startSentence())
            }
          >
            {view.sentenceButton === 'end' ? 'End sentence' : 'Start sentence'}
          </button>
        )}

        {view.decision && (
          <Decision
            decision={view.decision}
            message={view.message}
            autoRunAt={state.autoRunAt}
            autoRunSeconds={settings.autoRunSeconds}
            editing={editing}
            listening={view.listening}
          />
        )}

        {view.phase === 'running' && view.goesTo && (
          <p className="goes-to">
            <strong>Goes to:</strong> {view.goesTo}
          </p>
        )}

        {view.showExamples && !editing && (
          <div className="unclear-actions">
            <details className="examples">
              <summary>Show example sentences</summary>
              <p>You can sign sentences like these:</p>
              <ul>
                {EXAMPLE_SENTENCES.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </details>
            <button type="button" onClick={() => void window.signos.cancel()}>
              Clear these words
            </button>
          </div>
        )}

        {view.fix && (
          <button type="button" className="primary big" onClick={() => runFix(view.fix!.kind)}>
            {view.fix.label}
          </button>
        )}

        <hr />
        <Controls view={view} canUndo={state.canUndo} />
      </main>

      <LiveRegion text={view.announce} />
    </div>
  )
}
