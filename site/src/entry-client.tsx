import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import './theme/signos.css'
import './styles/tokens.css'
import './styles/page.css'
import './styles/desktop.css'
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App } from './App'
import { startMotion } from './motion'

const root = document.getElementById('root')!
const page = (
  <StrictMode>
    <App />
  </StrictMode>
)
startMotion()
// The built page already has its HTML. The dev server does not.
if (root.firstElementChild) hydrateRoot(root, page)
else createRoot(root).render(page)
