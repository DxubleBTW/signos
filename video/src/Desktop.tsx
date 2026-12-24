import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { drawScreen } from '../../site/src/world/screen'
import { mix } from './ease'
import { ICONS, type AppIcon } from './icons'

/** The desktop on the computer: 1280 by 800, like a laptop at 150%. Only the bar in it is SignOS. The rest stands in for Windows. */

export interface Desk {
  /** How far each window is open, 0 to 1. */
  note: number
  web: number
  /** Everything is minimized, for "Show the desktop". */
  down: number
  /** The bar rises when SignOS starts. */
  bar: number
}

const NOTE = ['Shopping list', '', 'Oat milk', 'Coffee', 'Rice', 'Something for Sunday']

function Window({ icon, title, box, open, down, children }: { icon: AppIcon; title: string; box: CSSProperties; open: number; down: number; children: ReactNode }) {
  if (open <= 0.001 || down >= 0.999) return null
  const style: CSSProperties = {
    ...box,
    opacity: Math.min(1, open * 1.6) * Math.min(1, (1 - down) * 2.2),
    transform: `translateY(${mix(0, 420, down)}px) scale(${mix(0.9, 1, open) * mix(1, 0.35, down)})`
  }
  return (
    <div className="window" style={style}>
      <div className="window-top">
        <img src={ICONS[icon]} />
        <span>{title}</span>
        <i />
        <b>
          <svg viewBox="0 0 46 10"><path d="M0 5h9M18 .5h9v9h-9zM36 .5l9 9m0-9l-9 9" /></svg>
        </b>
      </div>
      {children}
    </div>
  )
}

export function Desktop({ desk, children }: { desk: Desk; children: ReactNode }) {
  const wall = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    wall.current!.getContext('2d')!.setTransform(2, 0, 0, 2, 0, 0)
    drawScreen(wall.current!, { kind: 'rest', text: '' })
  }, [])
  return (
    <div className="desktop">
      <canvas ref={wall} width={2560} height={1600} />
      <Window icon="web" title="Weather in Boston" box={{ left: 590, top: 66, width: 570, height: 372 }} open={desk.web} down={desk.down}>
        <div className="web">
          <div className="web-bar">weather.gov</div>
          <p>Boston, MA</p>
          <strong>34°F</strong>
          <p>Light snow after 4 PM</p>
        </div>
      </Window>
      <Window icon="note" title="Shopping list - Notepad" box={{ left: 130, top: 130, width: 520, height: 330 }} open={desk.note} down={desk.down}>
        <div className="note">
          {NOTE.map((l, i) => (
            <p key={i}>{l || ' '}</p>
          ))}
        </div>
      </Window>
      <div className="taskbar" style={{ transform: `translateY(${(1 - desk.bar) * 60}px)` }}>
        {(['start', 'files', 'web', 'note', 'mail'] as const).map((name) => (
          <span key={name} data-open={(name === 'note' && desk.note > 0.5) || (name === 'web' && desk.web > 0.5) || undefined}>
            <img src={ICONS[name]} />
          </span>
        ))}
      </div>
      <div className="signos" style={{ transform: `translateY(${(1 - desk.bar) * 260}px)` }}>
        {children}
      </div>
    </div>
  )
}
