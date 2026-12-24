import { useEffect, useRef, useState } from 'react'
import { PcStage, usePc } from '../desktop/Pc'
import { motionOn } from '../motion'
import { clamp, onFrame, spring, type Spring } from '../thread/frame'
import { Scene, world, Words } from '../thread/World'

/** Three sentences ride on the ribbon. Throw one at the desktop, or press it. The app's own rules decide what happens. */

const TILES = ['Open YouTube', 'Close Notepad', 'Undo that']

function Tile({ text, target, onLand }: { text: string; target: () => DOMRect; onLand: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const stop = useRef<(() => void) | null>(null)
  /** Set after a drag, so its click does not count twice. */
  const dragged = useRef(false)
  useEffect(() => () => stop.current?.(), [])

  const x: Spring = { at: 0, speed: 0 }
  const y: Spring = { at: 0, speed: 0 }
  const place = (turn = 0, size = 1) => {
    ref.current!.style.transform = x.at || y.at ? `translate(${x.at}px, ${y.at}px) rotate(${turn}deg) scale(${size})` : ''
  }
  const fly = (home: DOMRect, land: boolean) => {
    const goal = target()
    const [tx, ty] = land ? [goal.left + goal.width / 2 - (home.left + home.width / 2), goal.top + goal.height * 0.72 - (home.top + home.height / 2)] : [0, 0]
    let landed = false
    let left = 0
    stop.current?.()
    const end = onFrame((_, dt) => {
      if (landed) {
        // It grows back in its place on the ribbon.
        left += dt
        const t = clamp(left / 0.3)
        x.at = y.at = 0
        ref.current!.style.transform = `scale(${1 - (1 - t) ** 3})`
        if (t === 1) (end(), place())
        return
      }
      const moving = spring(x, tx, 170, land ? 1 : 0.55, dt)
      const falling = spring(y, ty, 170, land ? 1 : 0.55, dt)
      const near = Math.hypot(tx - x.at, ty - y.at)
      place(clamp(x.speed / 90, -14, 14), land ? clamp(0.35 + near / 420, 0.35, 1) : 1)
      if (land && near < 34) {
        landed = true
        world.shake(goal.left, goal.top + 60, 1)
        onLand()
      } else if (!land && !moving && !falling) {
        x.at = y.at = 0
        place()
        end()
      }
    })
    stop.current = end
  }
  return (
    <button
      ref={ref}
      type="button"
      className="tile-word"
      onClick={() => {
        if (dragged.current) return void (dragged.current = false)
        if (motionOn()) fly(ref.current!.getBoundingClientRect(), true)
        else onLand()
      }}
      onPointerDown={(e) => {
        if (e.button || !motionOn()) return
        const el = e.currentTarget
        dragged.current = false
        stop.current?.()
        el.style.transform = ''
        x.at = y.at = x.speed = y.speed = 0
        const home = el.getBoundingClientRect()
        const [sx, sy] = [e.clientX, e.clientY]
        let last = { x: sx, y: sy, t: e.timeStamp }
        el.setPointerCapture(e.pointerId)
        const move = (m: PointerEvent) => {
          const dt = Math.max(1, m.timeStamp - last.t) / 1000
          x.speed = x.speed * 0.6 + ((m.clientX - last.x) / dt) * 0.4
          y.speed = y.speed * 0.6 + ((m.clientY - last.y) / dt) * 0.4
          last = { x: m.clientX, y: m.clientY, t: m.timeStamp }
          x.at = m.clientX - sx
          y.at = m.clientY - sy
          if (Math.hypot(x.at, y.at) > 6) dragged.current = true
          if (dragged.current) place(clamp(x.speed / 90, -14, 14), 1.06)
        }
        const up = (u: PointerEvent) => {
          el.removeEventListener('pointermove', move)
          el.removeEventListener('pointerup', up)
          el.removeEventListener('pointercancel', up)
          if (!dragged.current) return void (x.at = y.at = 0)
          // Anywhere on the way of the throw counts, so a flick is enough and a hard throw does not miss.
          const goal = target()
          const hits = [0, 0.25, 0.5, 0.75, 1].some((t) => {
            const [ex, ey] = [u.clientX + x.speed * 0.16 * t, u.clientY + y.speed * 0.16 * t]
            return ex > goal.left && ex < goal.right && ey > goal.top && ey < goal.bottom
          })
          fly(home, u.type === 'pointerup' && hits)
        }
        el.addEventListener('pointermove', move)
        el.addEventListener('pointerup', up)
        el.addEventListener('pointercancel', up)
      }}
    >
      {text}
    </button>
  )
}

export function Drive() {
  const pc = usePc()
  const [used, setUsed] = useState(false)
  return (
    <Scene id="drive" title="drive-title">
      <h2 id="drive-title" className="huge drive-title">
        <Words>Now you drive.</Words>
      </h2>
      <p className="hint drive-hint">{used ? 'Try another.' : 'Throw one at the desktop.'}</p>
      <div className="rail" data-anchor="rail">
        {TILES.map((t) => (
          <Tile
            key={t}
            text={t}
            target={() => pc.box.current!.getBoundingClientRect()}
            onLand={() => {
              setUsed(true)
              pc.sign(t)
            }}
          />
        ))}
      </div>
      <div className="drive-stage" data-anchor="drive">
        <PcStage pc={pc} label="Pretend desktop" />
      </div>
    </Scene>
  )
}
