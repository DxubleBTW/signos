import { useEffect, useRef } from 'react'
import { PcStage, usePc } from '../desktop/Pc'
import { RESULTS } from '../data/results'
import { motionOn } from '../motion'
import { Scene, useSeen, world, Words } from '../thread/World'

/** The question. Hold Yes, and a blue line closes around the bar. Let go early and it runs back. A short click or the keyboard answers at once.
 * The case is real: the words came back wrong, and the movement was known. */

const HOLD = 1000
/** A press shorter than this is a click. */
const CLICK = 260

export function Ask() {
  const pc = usePc()
  const seen = useSeen(pc.box, 0.5)
  const ring = useRef<SVGRectElement>(null)
  const { s, sign, answer, send } = pc
  const fresh = !s.sentence && !s.result && !s.offer
  useEffect(() => {
    if (!seen || !fresh) return
    const t = setTimeout(() => sign(RESULTS.rescued.signed, RESULTS.rescued.read), motionOn() ? 500 : 0)
    return () => clearTimeout(t)
  }, [seen, fresh])

  /** Fills the ring over one second, or lets it run back. */
  const held = useRef<{ from: number; timer: number; used: boolean } | null>(null)
  const show = (full: boolean) => {
    const r = ring.current
    if (!r) return
    r.style.transitionDuration = full ? `${HOLD}ms` : '260ms'
    r.style.strokeDashoffset = full ? '0' : '1'
  }
  const press = (e: React.PointerEvent) => {
    if (e.button || !(e.target as Element).closest('.yes')) return
    const from = performance.now()
    show(true)
    const done = () => {
      held.current!.used = true
      const b = pc.box.current!.getBoundingClientRect()
      world.shake(b.right, b.bottom, 1.4)
      answer(true)
      show(false)
    }
    held.current = { from, used: false, timer: window.setTimeout(done, HOLD) }
    addEventListener(
      'pointerup',
      () => {
        clearTimeout(held.current!.timer)
        show(false)
        if (performance.now() - from > CLICK) held.current!.used = true
      },
      { once: true }
    )
  }
  return (
    <Scene id="ask" title="ask-title">
      <h2 id="ask-title" className="big ask-title">
        <Words>It can misread, so it asks first.</Words>
      </h2>
      <div className="ask-stage" data-anchor="ask">
        <PcStage
          pc={pc}
          label="Pretend desktop with a question"
          around={(bar) => (
            <div
              className="asker"
              onPointerDown={press}
              onClickCapture={(e) => {
                // A hold that ended early is not a click.
                if (held.current?.used) e.stopPropagation()
                held.current = null
              }}
            >
              {bar}
              <svg className="ring" aria-hidden="true" focusable="false">
                <rect ref={ring} pathLength="1" />
              </svg>
            </div>
          )}
        />
      </div>
      <p className="hint ask-hint">
        {s.result ? (
          <button type="button" className="text-button" onClick={() => (send({ type: 'reset' }), pc.box.current?.focus({ preventScroll: true }))}>
            Ask again
          </button>
        ) : (
          'Hold Yes.'
        )}
      </p>
    </Scene>
  )
}
