import { browserEnv } from './browser'
import { startMedia } from './session'

/** Starts the camera and call code. Only the overlay window has `signosMedia`. */
export async function startRealtime(): Promise<void> {
  if (!window.signosMedia) return
  const env = browserEnv()
  if (import.meta.env.VITE_MOCK === '1') env.fetch = (await import('./loopback')).loopbackFetch()
  startMedia(window.signosMedia, env)
}
