import { useEffect, useRef, useState } from 'react'
import { describeAction } from '@engine/describe'
import { interpretWithRules } from '@engine/rules'
import { Bar } from '../desktop/Bar'
import { WindowFrame } from '../desktop/Stage'
import { motionOn } from '../motion'
import { LIST } from '../sim/desktop'
import { clamp, onFrame, spring, type Spring } from '../thread/frame'
import { Scene, world } from '../thread/World'

/** "Don't" ties a knot into the ribbon, and nothing gets through to the window. Take the word out, and the question comes. The app's rules decide both. */

export function Dont() {
  const [tied, setTied] = useState(true)
  const word = useRef<HTMLButtonElement>(null)
  const slot = useRef<HTMLSpanElement>(null)
  const dragged = useRef(false)
  const stop = useRef<(() => void) | null>(null)
  const pos = useRef<{ x: Spring; y: Spring }>({ x: { at: 0, speed: 0 }, y: { at: 0, speed: 0 } })

  useEffect(() => world.tie(tied), [tied])
  useEffect(() => () => stop.current?.(), [])

  /** Where the word waits when it is out of the sentence. */
  const outside = () => ({ x: slot.current!.offsetWidth * 0.08, y: -slot.current!.offsetHeight * 0.82 })
  const place = () => {
    const { x, y } = pos.current
    word.current!.style.transform = `translate(${x.at}px, ${y.at}px) rotate(${clamp(x.speed / 110, -12, 12) + (y.at < -20 ? -5 : 0)}deg)`
  }
  const settle = (inside: boolean) => {
    const goal = inside ? { x: 0, y: 0 } : outside()
    const { x, y } = pos.current
    stop.current?.()
    if (!motionOn()) {
      Object.assign(x, { at: goal.x, speed: 0 })
      Object.assign(y, { at: goal.y, speed: 0 })
      place()
    } else {
      const end = onFrame((_, dt) => {
        const a = spring(x, goal.x, 190, 0.5, dt)
        const b = spring(y, goal.y, 190, 0.5, dt)
        place()
        if (!a && !b) end()
      })
      stop.current = end
    }
    setTied(inside)
  }

  const read = interpretWithRules(`${tied ? "Don't " : ''}close Notepad`)
  return (
    <Scene id="dont" title="dont-title">
      <h2 id="dont-title" className="huge sentence">
        <span ref={slot} className="slot">
          <button
            ref={word}
            type="button"
            className="dont"
            aria-pressed={tied}
            data-out={!tied || undefined}
            onClick={() => {
              if (dragged.current) return void (dragged.current = false)
              settle(!tied)
            }}
            onPointerDown={(e) => {
              if (e.button) return
              const el = e.currentTarget
              const { x, y } = pos.current
              dragged.current = false
              stop.current?.()
              const [sx, sy] = [e.clientX - x.at, e.clientY - y.at]
              const [px, py] = [e.clientX, e.clientY]
              el.setPointerCapture(e.pointerId)
              const move = (m: PointerEvent) => {
                x.speed = (m.clientX - sx - x.at) * 40
                x.at = m.clientX - sx
                y.at = m.clientY - sy
                if (Math.hypot(m.clientX - px, m.clientY - py) > 6) dragged.current = true
                place()
              }
              const up = () => {
                el.removeEventListener('pointermove', move)
                el.removeEventListener('pointerup', up)
                el.removeEventListener('pointercancel', up)
                x.speed = 0
                if (!dragged.current) return
                const s = slot.current!
                settle(Math.abs(x.at) < s.offsetWidth * 0.5 && Math.abs(y.at) < s.offsetHeight * 0.5)
              }
              el.addEventListener('pointermove', move)
              el.addEventListener('pointerup', up)
              el.addEventListener('pointercancel', up)
            }}
          >
            Don’t
          </button>
        </span>{' '}
        close Notepad
      </h2>
      <div className="dont-window" data-anchor="window">
        <WindowFrame win={LIST} />
      </div>
      <div className="knot-place" data-anchor="knot" />
      <div className="dont-bar">
        <Bar
          clip={null}
          view={
            read?.kind === 'action'
              ? { kind: 'idle', text: describeAction(read.action, 'Notepad').question, small: 'Waits for your Yes.' }
              : { kind: 'result', ok: false, message: 'Not a command. Nothing runs.' }
          }
        />
      </div>
      <p className="hint dont-hint">{tied ? 'Pull the word out.' : 'Put it back.'}</p>
      <p role="status" className="sr-only">
        {tied ? 'With don’t: not a command. Nothing runs.' : 'Without don’t: SignOS asks before it closes Notepad.'}
      </p>
    </Scene>
  )
}
