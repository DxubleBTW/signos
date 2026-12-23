/** Every overlay phase and panel page side by side, for review and screenshots. Dev only. */
import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { LOOKS, type LookId } from '@shared/looks'
import '../common/base.css'
import './gallery.css'
import { OVERLAY_FIXTURES, PANEL_FIXTURES } from './fixtures'

type Theme = LookId
type Size = 'normal' | 'large' | 'largest'

const SIZES = {
  overlay: [
    { label: '620 x 720', w: 620, h: 720 },
    { label: '500 x 480 (small screen)', w: 500, h: 480 }
  ],
  panel: [
    { label: '900 x 680', w: 900, h: 680 },
    { label: '640 x 480', w: 640, h: 480 }
  ]
}

function frameUrl(view: 'overlay' | 'panel', fixture: string, theme: Theme, size: Size, live: boolean) {
  const q = new URLSearchParams({ view, fixture, theme, size })
  if (live) q.set('live', '1')
  return `./frame.html?${q.toString()}`
}

function Gallery() {
  const [theme, setTheme] = useState<Theme>('light')
  const [size, setSize] = useState<Size>('normal')
  const [overlaySize, setOverlaySize] = useState(0)
  const [panelSize, setPanelSize] = useState(0)
  const [live, setLive] = useState(false)
  const [filter, setFilter] = useState('')

  const o = SIZES.overlay[overlaySize]!
  const p = SIZES.panel[panelSize]!
  const match = (id: string) => filter === '' || id.includes(filter)

  return (
    <div className="gallery">
      <header className="gallery-controls">
        <h1>SignOS screens</h1>
        <p className="muted">
          Mock data only. Each frame is a separate page with its own fake <code>window.signos</code>. Frames hold their
          screen unless "Let actions run" is on.
        </p>
        <div className="row">
          <div className="field">
            <label htmlFor="g-theme">Colors</label>
            <select id="g-theme" value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
              {LOOKS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <label className="choice">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
            <span className="text">Let actions run</span>
          </label>
          <div className="field">
            <label htmlFor="g-size">Text size</label>
            <select id="g-size" value={size} onChange={(e) => setSize(e.target.value as Size)}>
              <option value="normal">Normal</option>
              <option value="large">Large</option>
              <option value="largest">Largest</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-osize">Overlay size</label>
            <select id="g-osize" value={overlaySize} onChange={(e) => setOverlaySize(Number(e.target.value))}>
              {SIZES.overlay.map((s, i) => (
                <option key={s.label} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-psize">Panel size</label>
            <select id="g-psize" value={panelSize} onChange={(e) => setPanelSize(Number(e.target.value))}>
              {SIZES.panel.map((s, i) => (
                <option key={s.label} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="g-filter">Only show</label>
            <input id="g-filter" type="text" value={filter} placeholder="for example confirm" onChange={(e) => setFilter(e.target.value.trim())} />
          </div>
        </div>
      </header>

      <section aria-labelledby="g-overlay">
        <h2 id="g-overlay">Overlay</h2>
        <div className="frames">
          {OVERLAY_FIXTURES.filter((f) => match(f.id)).map((f) => (
            <figure key={`${f.id}-${theme}-${size}-${live}`}>
              <figcaption>{f.title}</figcaption>
              <iframe title={`Overlay: ${f.title}`} src={frameUrl('overlay', f.id, theme, size, live)} width={o.w} height={o.h} />
            </figure>
          ))}
        </div>
      </section>

      <section aria-labelledby="g-panel">
        <h2 id="g-panel">Panel</h2>
        <div className="frames">
          {PANEL_FIXTURES.filter((f) => match(f.id)).map((f) => (
            <figure key={`${f.id}-${theme}-${size}-${live}`}>
              <figcaption>{f.title}</figcaption>
              <iframe title={`Panel: ${f.title}`} src={frameUrl('panel', f.id, theme, size, live)} width={p.w} height={p.h} />
            </figure>
          ))}
        </div>
      </section>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gallery />
  </StrictMode>
)
