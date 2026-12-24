import { Button } from '@astryxdesign/core/Button'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Clip as ClipInfo } from '../data/clips'
import { Icon } from '../Icon'
import { WAIT_SECONDS } from '../sim/session'
import { Clip } from './Clip'
import { Trace } from './Trace'

/** The SignOS bar, with the words, buttons and spacing of the app (../src/renderer/overlay). */

export interface Question {
  kind: 'question'
  words: string
  /** What Sign-Speak read, when SignOS knew the sentence by its movement instead. Empty when there were no words. */
  heard?: string | null
  question: string
  warnings: string[]
  /** Seconds until it runs by itself, or null when it waits. */
  left: number | null
  /** It never runs without a Yes. */
  sure: boolean
  yes: string
  held?: number
  /** Takes the place of the line about waiting, for example "Reading your answer." */
  note?: string | null
}
export type BarView =
  | { kind: 'idle'; text: string; small: string }
  | { kind: 'listening'; words: string[]; shown: number }
  | Question
  | { kind: 'result'; message: string; ok: boolean; undo?: boolean; /** Sentences that the signer may have meant. */ alike?: string[] }

export interface BarActions {
  onYes?: () => void
  onNo?: () => void
  onType?: () => void
  onStop?: () => void
  onUndo?: () => void
  onStopTimer?: () => void
  onChangeWords?: () => void
  onMeant?: (sentence: string) => void
}
export interface BarProps extends BarActions {
  view: BarView
  clip: ClipInfo | null
  /** Takes the place of the clip, for example the visitor's own camera. */
  camera?: ReactNode
  /** Who asks, in place of the clip. */
  asker?: ReactNode
  /** A held thumb can answer. */
  thumbs?: boolean
  /** A picture of the bar. The keyboard and screen readers skip it. */
  picture?: boolean
}

const useBrowserLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function Bar({ view, clip, camera, asker, thumbs = false, picture = false, onYes, onNo, onType, onStop, onUndo, onStopTimer, onChangeWords, onMeant }: BarProps) {
  const video = useRef<HTMLVideoElement>(null)
  const inside = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number>()
  // The bar grows from its old height to the new one.
  useBrowserLayout(() => {
    const watch = new ResizeObserver(([e]) => setHeight(e!.borderBoxSize[0]!.blockSize))
    watch.observe(inside.current!)
    return () => watch.disconnect()
  }, [])
  const reach = picture ? { tabIndex: -1 } : {}
  const now = () => video.current?.currentTime ?? 0

  let inner: ReactNode
  if (view.kind === 'question')
    inner = (
      <div className="card" key="card">
        <div className="card-top">
          {asker ?? (clip && <Clip clip={clip} playing />)}
          <div className="card-text">
            <p>
              <span className="soft">{view.heard != null ? 'Your signing:' : 'Your words:'}</span> {view.words}
            </p>
            {(picture || onChangeWords) && (
              <button {...reach} type="button" className="bar-link" onClick={onChangeWords}>
                <Icon name="pencil-simple" size={16} /> Change the words
              </button>
            )}
            {view.heard && <p className="card-heard">Sign-Speak read “{view.heard}”</p>}
            <p className="card-question">{view.question}</p>
            {view.warnings.map((w) => (
              <p className="card-warning" key={w}>
                <Icon name="warning" size={18} /> {w}
              </p>
            ))}
          </div>
        </div>
        <div className="card-answers">
          <span
            className="yes"
            data-timer={view.left !== null || undefined}
            style={{ '--held': view.held || (view.left === null ? 0 : (WAIT_SECONDS - view.left + 1) / WAIT_SECONDS) } as React.CSSProperties}
          >
            <Button {...reach} variant="primary" size="lg" label={view.yes} icon={<Icon name="check" />} onClick={onYes} />
          </span>
          <Button {...reach} size="lg" label="No" onClick={onNo} />
          {(clip || camera || Boolean(view.held)) && (
            <span className="card-camera">
              {camera ??
                (view.held ? (
                  <span className="clip clip-none clip-thumb">
                    <Icon name="thumbs-up" size={28} />
                  </span>
                ) : (
                  <Clip clip={clip} playing={false} />
                ))}
            </span>
          )}
        </div>
        <div className="card-note">
          {clip && !asker && <p className="card-clip">Synthetic avatar clip.</p>}
          {view.note ? (
            <p>{view.note}</p>
          ) : view.left === null ? (
            <p>{view.sure ? 'Only runs if you answer Yes.' : 'Waits for your answer.'}</p>
          ) : (
            <p>
              Runs in {view.left} {view.left === 1 ? 'second' : 'seconds'}.{' '}
              {(picture || onStopTimer) && (
                <button {...reach} type="button" className="bar-link" onClick={onStopTimer}>
                  Stop the timer
                </button>
              )}
            </p>
          )}
          {thumbs ? (
            <p className="ways">
              <Icon name="thumbs-up" size={16} />
              <Icon name="thumbs-down" size={16} /> Hold a thumb up or down, or sign it.
            </p>
          ) : (
            <p className="ways">
              <kbd>Esc</kbd> is No
            </p>
          )}
        </div>
      </div>
    )
  else
    inner = (
      <div className="slim" key="slim">
        {view.kind === 'listening' || camera ? (
          (camera ?? <Clip clip={clip} playing video={video} />)
        ) : (
          <span className={view.kind === 'result' && !view.ok ? 'mark mark-no' : 'mark'}>
            <Icon name={view.kind === 'idle' ? 'hand-waving' : view.ok ? 'check' : 'warning'} size={24} />
          </span>
        )}
        <div className="slim-text">
          {view.kind === 'listening' ? (
            <>
              <div className="reading">
                {clip && <Trace points={clip.trace} now={now} />}
                {view.shown === 0 ? (
                  <p className="slim-head">Reading your signs.</p>
                ) : (
                  <p className="slim-words">
                    {view.words.slice(0, view.shown).map((w, i) => (
                      <span className="word" key={i}>
                        {w}{' '}
                      </span>
                    ))}
                  </p>
                )}
              </div>
              <p className="bar-small">
                {clip && 'Synthetic avatar clip. '}
                <span className="bar-state">{view.shown === 0 ? 'Waiting for the first words' : 'These words may change'}</span>
              </p>
            </>
          ) : (
            <>
              <p className="slim-head">{view.kind === 'idle' ? view.text : view.message}</p>
              {view.kind === 'idle' && <p className="bar-small">{view.small}</p>}
              {view.kind === 'result' && Boolean(view.alike?.length) && (
                <div className="alike" role="group" aria-label="Did you mean">
                  <span className="bar-small">Did you mean</span>
                  {view.alike!.map((s) => (
                    <button {...reach} type="button" className="bar-link" key={s} onClick={() => onMeant?.(s)}>
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
        {view.kind === 'result' && view.undo && <Button {...reach} label="Undo" icon={<Icon name="arrow-counter-clockwise" size={18} />} onClick={onUndo} />}
        {view.kind !== 'listening' && (picture || onType) && <Button {...reach} label="Type a command" isIconOnly icon={<Icon name="keyboard" size={20} />} onClick={onType} />}
        {view.kind === 'listening' && (
          <span className="stop">
            <Button {...reach} label="Stop listening" isIconOnly icon={<Icon name="stop" size={18} />} onClick={onStop} />
          </span>
        )}
      </div>
    )

  return (
    <div className="bar" data-kind={view.kind} style={height ? { height } : undefined}>
      <div ref={inside} className="bar-in">
        {inner}
      </div>
    </div>
  )
}
