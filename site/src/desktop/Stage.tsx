import { useEffect, useRef, type ReactNode } from 'react'
import { Icon, type IconName } from '../Icon'
import { motionOn } from '../motion'
import type { AppName, Win } from '../sim/desktop'

/** A pretend Windows desktop: a wallpaper with depth, windows, and a task bar. */

const TILES: Record<AppName | 'Start' | 'Search', [IconName, string]> = {
  Start: ['squares-four', 'start'],
  Search: ['magnifying-glass-fill', 'search'],
  'File Explorer': ['folder-open', 'files'],
  Chrome: ['globe', 'web'],
  Notepad: ['notepad', 'note'],
  Mail: ['chat-text', 'mail'],
  Calculator: ['command', 'other'],
  Paint: ['pencil-simple', 'other'],
  Settings: ['gear-six', 'other']
}
export function Tile({ app, size = 26 }: { app: keyof typeof TILES; size?: number }) {
  const [icon, tone] = TILES[app]
  return (
    <span className={`tile tile-${tone}`} data-size={size}>
      <Icon name={icon} size={Math.round(size * 0.6)} />
    </span>
  )
}

export function Wallpaper() {
  return (
    <svg className="wallpaper" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <circle className="sun" cx="560" cy="500" r="135" />
      <path className="hill hill-1" d="M-80 640C120 560 260 600 430 530S760 470 930 540s330-60 500-10 200 60 290 40v520H-80Z" />
      <path className="hill hill-2" d="M-80 720c170-20 270-110 470-90s290 110 480 80 270-120 470-90 220 80 380 70v420H-80Z" />
      <path className="hill hill-3" d="M-80 770c200 60 330-20 520 0s300 90 520 50 290-110 470-70 200 60 290 50v300H-80Z" />
      <path className="hill hill-4" d="M-80 900c190-70 350-50 560-10s380 20 560-20 420-60 680 10v220H-80Z" />
    </svg>
  )
}

const LIST = ['Milk', 'Eggs', 'Tortillas', 'Coffee', 'Call the dentist about Tuesday']

function Inside({ win }: { win: Win }) {
  switch (win.app) {
    case 'Notepad':
      return (
        <div className="note">
          {win.title.startsWith('Shopping') && LIST.map((l) => <p key={l}>{l}</p>)}
          <p>
            {win.text}
            <span className="caret" />
          </p>
        </div>
      )
    case 'Chrome':
      return (
        <div className="web">
          <p className="web-address">{win.text || 'New tab'}</p>
          <span className="blank blank-wide" />
          <span className="blank" />
          <span className="blank" />
          <span className="blank blank-short" />
        </div>
      )
    case 'Mail':
      return (
        <div className="mail">
          {(win.text || 'To: ').split('\n').map((l, i) => (
            <p key={i}>{l}</p>
          ))}
        </div>
      )
    case 'Calculator':
      return (
        <div className="calc">
          <p>0</p>
          {[7, 8, 9, 4, 5, 6, 1, 2, 3].map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
      )
    default:
      return (
        <div className="web">
          <span className="blank blank-short" />
          <span className="blank blank-wide" />
          <span className="blank" />
        </div>
      )
  }
}

export function WindowFrame({ win, leaving = false, order = 0, onClose, children }: { win: Win; leaving?: boolean; order?: number; onClose?: () => void; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  // The title bar can be dragged with a pointer. Nothing depends on where a window is.
  const drag = (e: React.PointerEvent) => {
    if ((e.target as Element).closest('button') || !onClose) return
    const el = ref.current!
    const [x, y] = [e.clientX - (Number(el.dataset.x) || 0), e.clientY - (Number(el.dataset.y) || 0)]
    const bar = e.currentTarget as HTMLElement
    bar.setPointerCapture(e.pointerId)
    bar.onpointermove = (m) => {
      el.dataset.x = String(m.clientX - x)
      el.dataset.y = String(m.clientY - y)
      el.style.translate = `${el.dataset.x}px ${el.dataset.y}px`
    }
    bar.onpointerup = bar.onpointercancel = () => (bar.onpointermove = null)
  }
  return (
    <div ref={ref} className="window" data-app={win.app} data-leaving={leaving || undefined} style={{ zIndex: order }}>
      <div className="window-title" data-drag={onClose ? '' : undefined} onPointerDown={drag}>
        <Tile app={win.app} size={18} />
        <span className="window-name">{win.title}</span>
        <span className="window-min">
          <Icon name="minus" size={14} />
        </span>
        {onClose ? (
          <button type="button" className="window-x" aria-label={`Close ${win.title}`} onClick={onClose}>
            <Icon name="x" size={14} />
          </button>
        ) : (
          <span className="window-x">
            <Icon name="x" size={14} />
          </span>
        )}
      </div>
      {children ?? <Inside win={win} />}
    </div>
  )
}

/** Always in the task bar. Other apps join it while they are open. */
const PINNED = ['Start', 'Search', 'File Explorer', 'Chrome', 'Notepad'] as const

export function Stage({ open = [], children, picture = false, tall = false, label }: { open?: AppName[]; children: ReactNode; picture?: boolean; tall?: boolean; label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  // The hills move a little with the pointer, the near ones more.
  useEffect(() => {
    const el = ref.current!
    const move = (e: PointerEvent) => {
      if (!motionOn() || e.pointerType === 'touch') return
      const r = el.getBoundingClientRect()
      if (r.bottom < 0 || r.top > innerHeight) return
      el.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3))
      el.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3))
    }
    addEventListener('pointermove', move, { passive: true })
    return () => removeEventListener('pointermove', move)
  }, [])
  return (
    <div ref={ref} className={tall ? 'stage stage-tall' : 'stage'} {...(picture ? { 'aria-hidden': true } : label ? { role: 'group', 'aria-label': label } : {})}>
      <Wallpaper />
      <div className="stage-in">
        {children}
        <div className="taskbar" aria-hidden="true">
          {[...PINNED, ...open.filter((a) => !(PINNED as readonly string[]).includes(a))].map((a) => (
            <span key={a} className="task" data-open={open.includes(a as AppName) || undefined}>
              <Tile app={a} />
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
