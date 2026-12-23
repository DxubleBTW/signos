import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../common/base.css'
import './panel.css'
import { PanelApp } from './Panel'

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <PanelApp />
    </StrictMode>
  )
}
