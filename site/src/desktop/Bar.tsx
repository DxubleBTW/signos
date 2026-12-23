import { Button } from '@astryxdesign/core/Button'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Clip as ClipInfo } from '../data/clips'
import { Icon } from '../Icon'
import { Clip } from './Clip'
import { Trace } from './Trace'

/** The SignOS bar, as the app draws it: slim while it listens, a card only when it has a question. */

export type BarView =
  | { kind: 'idle'; text: string }
  | { kind: 'listening'; words: string[]; shown: number }
  | { kind: 'question'; said: string; question: string; note: string; yes: string; held?: number }
  | { kind: 'result'; message: string; ok: boolean; undo?: boolean }

export interface BarActions {
  onYes?: () => void
  onNo?: () => void
  onType?: () => void
  onStop?: () => void
  onUndo?: () => void
}
export interface BarProps extends BarActions {
  view: BarView
  clip: ClipInfo | null
  /** Takes the place of the clip, for example the visitor's own camera. */
  camera?: ReactNode
  /** A picture of the bar. The keyboard and screen readers skip it. */
  picture?: boolean
}

const useBrowserLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function Bar({ view, clip, camera, picture = false, onYes, onNo, onType, onStop, onUndo }: BarProps) {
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
  const signing = camera ?? <Clip clip={clip} playing={view.kind === 'listening'} video={video} />

  return (
    <div className="bar" data-kind={view.kind} style={height ? { height } : undefined}>
      <div ref={inside} className="bar-in">
        {view.kind === 'question' ? (
          <div className="card" key="card">
            <div className="card-top">
              {clip && <Clip clip={clip} playing />}
              <div className="card-text">
                <p className="bar-small">You signed: {view.said}</p>
                <p className="card-question">{view.question}</p>
                <p className="bar-small">{view.note}</p>
              </div>
            </div>
            <div className="card-answers">
              <span className="yes" style={{ '--held': view.held ?? 0 } as React.CSSProperties}>
                <Button {...reach} variant="primary" size="lg" label={view.yes} icon={<Icon name="check" />} onClick={onYes} />
              </span>
              <Button {...reach} size="lg" label="No" onClick={onNo} />
              {(clip || camera || view.held) && (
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
          </div>
        ) : (
          <div className="slim" key="slim">
            {view.kind === 'result' ? (
              <span className={view.ok ? 'done' : 'done done-no'}>
                <Icon name={view.ok ? 'check' : 'x'} size={24} />
              </span>
            ) : (
              signing
            )}
            {view.kind === 'listening' && clip && <Trace points={clip.trace} now={now} />}
            <p className="slim-words">
              {view.kind === 'listening' ? (
                view.shown === 0 ? (
                  <span className="wait">Watching your hands</span>
                ) : (
                  view.words.slice(0, view.shown).map((w, i) => (
                    <span className="word" key={i}>
                      {w}{' '}
                    </span>
                  ))
                )
              ) : view.kind === 'result' ? (
                view.message
              ) : (
                view.text
              )}
            </p>
            {view.kind === 'result' && view.undo && <Button {...reach} label="Undo" onClick={onUndo} />}
            {view.kind !== 'result' && <Button {...reach} label="Type a command" isIconOnly icon={<Icon name="keyboard" size={22} />} onClick={onType} />}
            {view.kind === 'listening' && (
              <span className="stop">
                <Button {...reach} label="Stop listening" isIconOnly icon={<Icon name="stop" size={18} />} onClick={onStop} />
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
