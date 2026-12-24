import { app, shell } from 'electron'
import { isSafeToOpen } from '@engine/files'
import type { SettingsPage } from '@shared/actions'
import { launchApp, listInstalledApps } from './apps'
import { listControls, pressControl } from './controls'
import type { Desktop, FoundFile, InstalledApp } from './desktop'
import { findUserFiles } from './files'
import * as user32 from './user32'
import * as sound from './volume'

const FRESH_MS = 30_000
const SETTINGS: Record<SettingsPage, string> = {
  wifi: 'network-wifi', bluetooth: 'bluetooth', display: 'display', sound: 'sound', battery: 'powersleep', updates: 'windowsupdate', notifications: 'notifications',
  accessibility: 'easeofaccess', captions: 'easeofaccess-closedcaptioning', camera: 'privacy-webcam', apps: 'appsfeatures', language: 'regionlanguage',
  date: 'dateandtime', background: 'personalization-background', mouse: 'mousetouchpad', printers: 'printers', storage: 'storagesense'
}

export function createDesktop(): Desktop {
  let apps: Promise<InstalledApp[]> | null = null
  let appsAt = 0
  let files: Promise<FoundFile[]> | null = null
  let filesAt = 0

  return {
    windows: user32.listWindows,
    isOpen: user32.isOpen,
    canControl: user32.canControl,
    keysUp: user32.keysUp,
    focus: user32.focus,
    close: user32.close,
    type: user32.type,
    press: user32.press,
    volume: sound.getVolume,
    setVolume: sound.setVolume,
    setMuted: sound.setMuted,
    apps({ refresh = false } = {}) {
      if (!apps || (refresh && Date.now() - appsAt > FRESH_MS)) {
        appsAt = Date.now()
        apps = listInstalledApps().catch(() => {
          apps = null
          return []
        })
      }
      return apps
    },
    launch: launchApp,
    files() {
      if (!files || Date.now() - filesAt > FRESH_MS) {
        filesAt = Date.now()
        files = findUserFiles((['desktop', 'documents', 'downloads', 'pictures', 'videos', 'music'] as const).map((name) => app.getPath(name)))
      }
      return files
    },
    async openFile(path) {
      return isSafeToOpen(path.split(/[\\/]/).at(-1) ?? '') && (await shell.openPath(path)) === ''
    },
    async openUrl(url) {
      if (!/^(?:https:\/\/|mailto:)/.test(url)) throw new Error('address not allowed')
      await shell.openExternal(url)
    },
    openSettings: (page) => shell.openExternal(`ms-settings:${SETTINGS[page]}`),
    openFolder: async (folder) => (await shell.openPath(app.getPath(folder))) === '',
    controls: listControls,
    pressControl
  }
}
