import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startRealtime } from '@realtime/start'
import '../common/base.css'
import './overlay.css'
import { OverlayApp } from './Overlay'

const root = document.getElementById('root')
if (root) {
  createRoot(root).render(
    <StrictMode>
      <OverlayApp />
    </StrictMode>
  )
}
void startRealtime()
