import { browserEnv } from './browser'
import { loadHands, onHands } from './hands'
import { startMedia } from './session'

/** The first call in a window makes Chromium look up its video codecs, which freezes it for over a second. Do that at launch. */
async function warmUpCalls(): Promise<void> {
  const pc = new RTCPeerConnection()
  pc.addTransceiver('video')
  await pc.setLocalDescription(await pc.createOffer())
  pc.close()
}

/** Starts the camera and call code. Only the overlay window has `signosMedia`. */
export async function startRealtime(): Promise<void> {
  if (!window.signosMedia) return
  const env = browserEnv()
  if (import.meta.env.VITE_MOCK === '1') {
    env.fetch = (await import('./loopback')).loopbackFetch()
    Object.assign(window, { onHands })
  }
  void loadHands().catch(() => undefined)
  void warmUpCalls().catch(() => undefined)
  startMedia(window.signosMedia, env)
}
