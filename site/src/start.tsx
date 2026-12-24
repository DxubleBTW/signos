import '@astryxdesign/core/reset.css'
import '@astryxdesign/core/astryx.css'
import './theme/signos.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/desktop.css'
import { StrictMode, type ReactNode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { startMotion } from './motion'

export function start(page: ReactNode): void {
  const root = document.getElementById('root')!
  const all = <StrictMode>{page}</StrictMode>
  startMotion()
  // The built page already has its HTML. The dev server does not.
  if (root.firstElementChild) hydrateRoot(root, all)
  else createRoot(root).render(all)
}
