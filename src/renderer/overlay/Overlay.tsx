import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AppState } from '@shared/state'
import type { Settings } from '@shared/settings'
import { useAppState, useAppearance, useSettings } from '../common/hooks'
import { Icon, type IconName } from '../common/Icon'
import { LiveRegion } from '../common/LiveRegion'
import { MoveLine } from '../common/MoveLine'
import { useCoach } from '../common/useHands'
import { overlayView, type OverlayView } from '../lib/viewModel'
import { Answers } from './Answers'
import { DidYouMean, TryOne, TypeCommand } from './Extras'
import { Picture, Video } from './Picture'
import { useCard } from './useCard'
import { Words } from './Words'

export function OverlayApp() {
  const state = useAppState()
  const settings = useSettings()
  useAppearance(settings)
  if (!state || !settings) return null
  return <OverlayScreen state={state} settings={settings} />
}

function runFix(kind: NonNullable<OverlayView['fix']>['kind']): void {
  if (kind === 'retry') void window.signos.startListening()
  else if (kind === 'camera_permission') void window.signos.openCameraSettings()
  else void window.signos.openPanel('settings')
}

type Phase = AppState['phase']
/** SignOS is reading or doing something. Only stopping makes sense then. */
const BUSY = new Set<Phase>(['signing', 'finishing', 'thinking', 'running'])
const STARTING = new Set<Phase>(['connecting', 'waiting'])
const WAITS = new Set<Phase>(['connecting', 'waiting', 'finishing', 'thinking', 'running'])
const TILE: Partial<Record<Phase, IconName>> = { failed: 'warning', unclear: 'warning', done: 'check' }

function Square({ icon, label, ...rest }: { icon: IconName; label: string } & React.ComponentProps<'button'>) {
  return (
    <button type="button" className="square" title={label} {...rest}>
      <Icon name={icon} />
      <span className="sr-only">{label}</span>
    </button>
  )
}

/** One slim bar. It grows upward into a card when it has a question, and is a bar again after the answer. */
export function OverlayScreen({ state, settings }: { state: AppState; settings: Settings }) {
  const view = overlayView(state, {
    handsFree: settings.handsFree,
    avatarOn: settings.avatarOn,
    hotkey: settings.hotkey,
    autoRunSeconds: settings.autoRunSeconds
  })
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState<'type' | 'more' | null>(null)
  const [undone, setUndone] = useState<{ text: string; ok: boolean } | null>(null)
  const card = useRef<HTMLElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const typeButton = useRef<HTMLButtonElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const tip = useCoach(view.phase === 'ready' || view.phase === 'signing', view.mirrorCamera)
  useCard(card, back)
  const { decision, phase } = view

  // A new phase ends any edit in progress.
  useEffect(() => {
    setEditing(false)
    setUndone(null)
    if (phase !== 'idle' && phase !== 'ready') setOpen(null)
  }, [phase])

  // When the control that had focus disappears, put focus on the new heading, never on Yes.
  useEffect(() => {
    if (!document.hasFocus()) return
    const active = document.activeElement
    if (active && active !== document.body && active.isConnected) return
    headingRef.current?.focus({ preventScroll: false })
  }, [phase, view.heading])

  // Esc means No while a question is shown.
  useEffect(() => {
    if (!decision && open !== 'more') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      if (decision) return void window.signos.cancel()
      setOpen(null)
      moreButton.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [decision !== null, open])

  const closeType = () => {
    setOpen(null)
    requestAnimationFrame(() => typeButton.current?.focus())
  }
  const undo = async () => {
    const result = await window.signos.undo()
    setUndone({ text: result.message, ok: result.ok })
  }

  const t = state.transcript
  const words = view.words && (
    <Words words={view.words} editing={editing} onEditingChange={setEditing} offerFeedback={Boolean(settings.sendFeedback && t?.edited && t.canSendFeedback)} />
  )
  const clip = state.source === 'clip'
  const picture = (size: 'bar' | 'big' | 'corner') =>
    view.video !== 'none' && <Picture size={size} clip={clip} mirrored={view.mirrorCamera} label={size === 'corner' ? null : view.videoLabel} reading={phase === 'signing'} />
  // A small clip goes by too fast to follow.
  const big = (settings.bigPicture || clip) && !decision && view.video !== 'none'

  const target = decision?.goesTo ?? (phase === 'running' ? view.goesTo : null)
  const goesTo = target && (
    <p className="goes-to">
      <span className="muted">Goes to</span> <strong>{target}</strong>
    </p>
  )
  const heading = (
    // The key makes a new heading come in again.
    <h2 key={view.heading} id="heading" ref={headingRef} tabIndex={-1}>
      {view.heading}
    </h2>
  )
  const past = [...new Set(state.history.filter((h) => h.outcome === 'done').map((h) => h.sentence))]

  /** What grows out of the bar. */
  let sheet: ReactNode = null
  if (decision)
    sheet = (
      <div className="question" key={decision.id}>
        {view.video === 'avatar' && (
          <div className="avatar">
            <Video stream="avatar" name="Signing avatar" />
          </div>
        )}
        <div className="question-text" data-long={decision.details.length > 0}>
          {words}
          {!editing && heading}
          {decision.warnings.length > 0 && (
            <ul className="warnings">
              {decision.warnings.map((w) => (
                <li key={w}>
                  <span className="sr-only">Warning: </span>
                  <Icon name="warning" />
                  {w}
                </li>
              ))}
            </ul>
          )}
          {goesTo}
          {decision.details.map((d) => (
            <figure key={d.label} className="details">
              <figcaption className="muted">{d.label}</figcaption>
              <blockquote tabIndex={0}>{d.text}</blockquote>
            </figure>
          ))}
          {decision.note && <p className="muted">{decision.note}</p>}
          {view.message && <p className="message">{view.message}</p>}
        </div>
      </div>
    )
  else if (phase === 'unclear')
    sheet = (
      <div className="stack">
        {!editing && heading}
        {words}
        {view.words && !editing && <DidYouMean text={view.words.text} alike={state.alike} phrases={settings.shortcuts.map((s) => s.phrase)} past={past} />}
      </div>
    )
  else if (open === 'more')
    sheet = (
      <div className="stack">
        {phase === 'idle' && <TryOne canPlayClips={!view.needsAccessCode} onPick={() => setOpen(null)} />}
        <ul className="menu">
          <li>
            <button type="button" onClick={() => void window.signos.openPanel('settings')}>
              <Icon name="settings" /> Settings
            </button>
          </li>
          <li>
            <button type="button" onClick={() => void window.signos.openPanel('history')}>
              <Icon name="history" /> History
            </button>
          </li>
          <li>
            <button type="button" onClick={() => void window.signos.hideOverlay()}>
              <Icon name="hide" /> Hide SignOS
            </button>
          </li>
        </ul>
      </div>
    )

  const reading = view.words && !view.words.editable && phase !== 'failed' && phase !== 'done'
  /** The line under the words or the heading. */
  const small = undone ? null : (tip?.text ?? view.message ?? (view.words && !view.words.final ? view.words.label : view.detail))
  const barText = (
    <div className="bar-text">
      {phase === 'unclear' ? (
        <p className="small">Sign it again, pick one above, or change the words.</p>
      ) : reading ? (
        <>
          <div className="reading">
            {phase === 'signing' && <MoveLine mirrored={view.mirrorCamera} />}
            {view.words!.text ? words : heading}
          </div>
          {view.words!.text && phase !== 'signing' ? <h2 ref={headingRef} tabIndex={-1} className="small">{view.detail ? `${view.heading}. ${view.detail}` : view.heading}</h2> : <p className="small" data-tip={tip !== null}>{small}</p>}
          {goesTo}
        </>
      ) : (
        <>
          {heading}
          {small && (
            <p className="small" data-tip={tip !== null}>
              {small}
            </p>
          )}
        </>
      )}
      {view.modeNote && <p className="small">{view.modeNote}</p>}
      <div role="status">{undone && <p className={undone.ok ? 'small' : 'small error'}>{undone.text}</p>}</div>
    </div>
  )

  const busy = BUSY.has(phase)
  const buttons = (
    <div className="bar-buttons">
      {state.canUndo && !undone?.ok && !busy && (
        <button type="button" onClick={() => void undo()}>
          <Icon name="undo" /> Undo
        </button>
      )}
      {view.showExamples && (
        <button type="button" onClick={() => void window.signos.cancel()}>
          Clear words
        </button>
      )}
      {view.fix && (
        <button type="button" className="primary" onClick={() => runFix(view.fix!.kind)}>
          {view.fix.label}
        </button>
      )}
      {phase === 'idle' && view.needsAccessCode && (
        <button type="button" className="primary" onClick={() => void window.signos.openPanel('settings')}>
          Add a code
        </button>
      )}
      {view.showStart && !view.fix && (
        <button type="button" className="primary" onClick={() => void window.signos.startListening()}>
          Start listening
        </button>
      )}
      {clip && view.listening && !busy && (
        <button type="button" onClick={() => void window.signos.useCamera()}>
          Use my camera
        </button>
      )}
      {view.sentenceButton && (
        <button type="button" className={view.sentenceButtonMain ? 'primary' : undefined} onClick={() => void (view.sentenceButton === 'end' ? window.signos.endSentence() : window.signos.startSentence())}>
          {view.sentenceButton === 'end' ? 'End sentence' : 'Start sentence'}
        </button>
      )}
      {!busy && !STARTING.has(phase) && <Square ref={typeButton} icon="keyboard" label="Type a command" onClick={() => setOpen('type')} />}
      {view.showStop && <Square icon="stop" label="Stop listening" data-kind="stop" onClick={() => void window.signos.stopListening()} />}
      {!busy && phase !== 'unclear' && <Square ref={moreButton} icon={open === 'more' ? 'close' : 'more'} label={open === 'more' ? 'Close' : 'More'} aria-expanded={open === 'more'} onClick={() => setOpen(open === 'more' ? null : 'more')} />}
    </div>
  )

  return (
    <main className="card" ref={card} data-phase={phase} data-frame={view.frame}>
      <div className="card-back" ref={back} aria-hidden="true" />
      <h1 className="sr-only">SignOS: {view.status}</h1>
      {big && picture('big')}
      {sheet && <div className="sheet">{sheet}</div>}
      {editing ? null : decision ? (
        <>
          <Answers decision={decision} autoRunAt={state.autoRunAt} autoRunSeconds={settings.autoRunSeconds} thumbs={view.listening && !clip} describedBy="heading">
            {picture('corner')}
          </Answers>
          {(view.videoLabel || view.modeNote || view.sentenceButton) && (
            <div className="answers-note">
              {view.videoLabel && view.video !== 'none' && <p>Small picture: {view.videoLabel}</p>}
              {view.sentenceButton && (
                <button type="button" onClick={() => void (view.sentenceButton === 'end' ? window.signos.endSentence() : window.signos.startSentence())}>
                  {view.sentenceButton === 'end' ? 'End sentence' : 'Start sentence'}
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="bar">
          {!big &&
            (picture('bar') || (
              <span className="tile" data-busy={WAITS.has(phase)} data-kind={phase} aria-hidden="true">
                <Icon name={view.needsAccessCode && phase === 'idle' ? 'key' : (TILE[phase] ?? 'hand')} />
              </span>
            ))}
          {open === 'type' ? <TypeCommand onClose={closeType} /> : barText}
          {open !== 'type' && buttons}
        </div>
      )}
      <LiveRegion text={view.announce} />
    </main>
  )
}
