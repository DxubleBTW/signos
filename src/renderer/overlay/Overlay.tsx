import { useEffect, useRef, useState } from 'react'
import type { AppState } from '@shared/state'
import type { Settings } from '@shared/settings'
import { useAppState, useAppearance, useSettings } from '../common/hooks'
import { useInk } from '../common/ink'
import { LiveRegion } from '../common/LiveRegion'
import { Pop } from '../common/Pop'
import { useCoach } from '../common/useHands'
import { overlayView, type OverlayView } from '../lib/viewModel'
import { Answers } from './Answers'
import { DidYouMean, TryOne, TypeCommand } from './Extras'
import { Stage } from './Stage'
import { Words } from './Words'

export function OverlayApp() {
  const state = useAppState()
  const settings = useSettings()
  useAppearance(settings)
  useInk()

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
  const [eager, setEager] = useState(false)
  const [undone, setUndone] = useState<{ text: string; ok: boolean } | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const tip = useCoach(view.phase === 'ready' || view.phase === 'signing', view.mirrorCamera)
  const { compact } = settings

  // A new phase ends any edit in progress.
  useEffect(() => {
    setEditing(false)
    setUndone(null)
  }, [state.phase])

  // When the control that had focus disappears, put focus on the new heading, never on Yes.
  useEffect(() => {
    if (!document.hasFocus()) return
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    headingRef.current?.focus({ preventScroll: false })
  }, [state.phase, view.heading])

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
  const undo = async () => {
    const result = await window.signos.undo()
    setUndone({ text: result.message, ok: result.ok })
  }

  const words = view.words && <Words words={view.words} editing={editing} onEditingChange={setEditing} offerFeedback={offerFeedback} />

  const heading = (
    // The key makes a new heading come in with a hop.
    <div className="phase-heading" key={view.heading} data-solid>
      {view.message && !view.decision && <p className="message">{view.message}</p>}
      <h2 ref={headingRef} tabIndex={-1} className={view.decision ? 'question' : view.heading.length < 19 ? 'short' : undefined}>
        {view.heading}
      </h2>
      {view.detail && <p className="muted detail">{view.detail}</p>}
    </div>
  )

  /** Short lines that fit next to the drawn hand. */
  const onStage = view.video === 'none' && ['idle', 'connecting', 'waiting'].includes(view.phase)
  const goesTo = view.decision?.goesTo ?? (view.phase === 'running' ? view.goesTo : null)
  const target = goesTo && (
    <p className="goes-to">
      <strong>Goes to:</strong> {goesTo}
    </p>
  )
  const past = [...new Set(state.history.filter((h) => h.outcome === 'done').map((h) => h.sentence))]
  const showStart = view.showStart && view.fix?.kind !== 'retry'

  return (
    <div className="overlay" data-frame={view.frame} data-compact={compact} data-phase={view.phase} data-long={view.decision ? view.decision.details.length > 0 : undefined}>
      <header className="bar">
        <h1 className="status">
          <span className="sr-only">SignOS: </span>
          <Pop text={view.status} />
        </h1>
        <div className="bar-buttons">
          <button type="button" onClick={() => void window.signos.updateSettings({ compact: !compact })}>
            {compact ? 'Larger' : 'Smaller'}
          </button>
          {!compact && (
            <button type="button" onClick={() => void window.signos.openPanel('settings')}>
              Settings
            </button>
          )}
          <button type="button" onClick={() => void window.signos.hideOverlay()}>
            Hide
          </button>
        </div>
      </header>

      <Stage view={view} clip={state.source === 'clip'} eager={eager} tip={tip}>
        {onStage && heading}
      </Stage>

      <main className="body">
        {!onStage && !view.decision && !WORDS_FIRST.has(view.phase) && heading}
        {words}
        {!view.decision && WORDS_FIRST.has(view.phase) && heading}
        {!view.decision && target}
        {view.decision?.note && <p className="muted">{view.decision.note}</p>}
        {view.decision && view.message && <p className="message">{view.message}</p>}
        {view.modeNote && <p className="muted mode-note">{view.modeNote}</p>}

        {view.phase === 'unclear' && view.words && !editing && (
          <DidYouMean text={view.words.text} phrases={settings.shortcuts.map((s) => s.phrase)} past={past} />
        )}
        {view.phase === 'idle' && <TryOne canPlayClips={!view.needsAccessCode} />}
      </main>

      {!editing && (
        <footer className="foot">
          <div role="status">{undone && <p className={undone.ok ? undefined : 'error'}>{undone.text}</p>}</div>

          {view.decision && (
            <>
              {heading}
              {view.decision.details.length > 0 && (
                <dl className="details" tabIndex={0} aria-label="The whole text" role="group">
                  {view.decision.details.map((d) => (
                    <div key={d.label}>
                      <dt>{d.label}</dt>
                      <dd>{d.text}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {target}
              {view.decision.warnings.length > 0 && (
                <ul className="warnings">
                  {view.decision.warnings.map((w) => (
                    <li key={w}>
                      <strong>Warning:</strong> {w}
                    </li>
                  ))}
                </ul>
              )}
              <Answers decision={view.decision} autoRunAt={state.autoRunAt} autoRunSeconds={settings.autoRunSeconds} thumbs={view.listening && state.source !== 'clip'} />
            </>
          )}
          {view.fix && (
            <button type="button" className="primary big" onClick={() => runFix(view.fix!.kind)}>
              {view.fix.label}
            </button>
          )}
          {view.phase === 'idle' && view.needsAccessCode && (
            <button type="button" className="primary big" onClick={() => void window.signos.openPanel('settings')}>
              Add an access code
            </button>
          )}
          {showStart && !view.decision && (
            <button
              type="button"
              className={view.fix ? undefined : 'primary big'}
              onClick={() => void window.signos.startListening()}
              onPointerEnter={() => setEager(true)}
              onPointerLeave={() => setEager(false)}
              onFocus={() => setEager(true)}
              onBlur={() => setEager(false)}
            >
              Start listening
            </button>
          )}
          {view.sentenceButton && (
            <button
              type="button"
              className={view.sentenceButtonMain ? 'primary big' : undefined}
              onClick={() => void (view.sentenceButton === 'end' ? window.signos.endSentence() : window.signos.startSentence())}
            >
              {view.sentenceButton === 'end' ? 'End sentence' : 'Start sentence'}
            </button>
          )}
          {!view.decision && (view.showStop || state.canUndo || view.showExamples) && (
            <div className="row">
              {state.canUndo && (
                <button type="button" onClick={() => void undo()}>
                  Undo last action
                </button>
              )}
              {view.showExamples && (
                <button type="button" onClick={() => void window.signos.cancel()}>
                  {compact ? 'Clear words' : 'Clear these words'}
                </button>
              )}
              {view.showStop && (
                <button type="button" onClick={() => void window.signos.stopListening()}>
                  Stop listening
                </button>
              )}
            </div>
          )}
          {!view.decision && !compact && <TypeCommand />}
        </footer>
      )}

      <LiveRegion text={view.announce} />
    </div>
  )
}
