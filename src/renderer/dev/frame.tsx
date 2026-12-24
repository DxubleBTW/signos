/**
 * One overlay or panel screen with the mock API, chosen by the query string:
 *   frame.html?view=overlay&fixture=review&theme=nord&size=large
 *   frame.html?view=panel&fixture=history#/history
 * `live=1` lets the mock run actions instead of holding the screen.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { LOOKS } from '@shared/looks'
import '../common/base.css'
import { createMock } from './mock'
import { OVERLAY_FIXTURES, PANEL_FIXTURES } from './fixtures'
import { startFakeStreams } from './fakeStreams'

const q = new URLSearchParams(location.search)
const viewName = q.get('view') === 'panel' ? 'panel' : 'overlay'
const fixtures = viewName === 'panel' ? PANEL_FIXTURES : OVERLAY_FIXTURES
const fixture = fixtures.find((f) => f.id === q.get('fixture')) ?? fixtures[0]!
const theme = LOOKS.find((l) => l.id === q.get('theme'))?.id
const size = q.get('size')

const settings = {
  ...fixture.settings,
  ...(q.get('big') ? { bigPicture: true } : {}),
  ...(theme ? { theme } : {}),
  ...(size === 'normal' || size === 'large' || size === 'largest' ? { textSize: size } : {})
}

if (viewName === 'panel' && 'page' in fixture && !location.hash) {
  location.hash = `#/${fixture.page}`
}

window.signos = createMock({
  state: fixture.state,
  settings,
  access: fixture.access,
  taught: fixture.taught,
  frozen: q.get('live') !== '1',
  onOpenPanel: (page) => {
    if (viewName === 'panel') location.hash = `#/${page}`
  }
})

void startFakeStreams(q.get('still') !== '1')

async function main() {
  const root = document.getElementById('root')!
  if (viewName === 'panel') {
    await import('../panel/panel.css')
    const { PanelApp } = await import('../panel/Panel')
    createRoot(root).render(
      <StrictMode>
        <PanelApp />
      </StrictMode>
    )
  } else {
    // The real window is clear. This stands in for the desktop behind it.
    document.documentElement.style.background = 'linear-gradient(160deg, #8fb2d6, #e9c4a0)'
    await import('../overlay/overlay.css')
    const { OverlayApp } = await import('../overlay/Overlay')
    createRoot(root).render(
      <StrictMode>
        <OverlayApp />
      </StrictMode>
    )
  }
}

void main()
