import { appendFile } from 'node:fs/promises'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BrowserWindow, Menu, Tray, app, dialog, globalShortcut, ipcMain, nativeImage, powerMonitor, protocol, safeStorage, screen, session, shell, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import type { PanelPage, Result, SignosApi } from '@shared/api'
import type { MediaCommand } from '@shared/media'
import { MediaEventSchema, OfferId } from './checks'
import { createController, type TargetWindow } from './controller'
import { createExecutor } from './executor'
import { clipProblem, serveClip, servePage } from './pages'
import { createServerClient } from './serverClient'
import { ServerError } from './serverError'
import { createStore } from './store'
import type { Settings } from '@shared/settings'
import { createDesktop } from './windows'
import { isOpen, windowInUse } from './windows/user32'

declare const __SERVER_URL__: string

const here = fileURLToPath(new URL('.', import.meta.url))
const PAGES = join(here, '..', 'renderer')
const RESOURCES = app.isPackaged ? process.resourcesPath : join(here, '..', '..', 'resources')
const CLIPS = join(RESOURCES, 'clips')
const ORIGIN = 'signos://app'
/** Larger text gets a larger window, as far as the screen allows. */
const overlaySize = ({ compact, textSize }: Settings, room: number) => {
  const k = { normal: 1, large: 1.15, largest: 1.3 }[textSize]
  const [width, height] = compact ? [300, 400] : [400, 700]
  return { width: Math.round(width * k), height: Math.min(Math.round(height * k), room - 32) }
}
const CODE = z.string().trim().min(8).max(100)

protocol.registerSchemesAsPrivileged([
  { scheme: 'signos', privileges: { standard: true, secure: true, supportFetchAPI: true } },
  { scheme: 'signos-clip', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }
])

/** Lets a check run use its own settings folder. Ignored in the installed app. */
if (!app.isPackaged && process.env.SIGNOS_PROFILE) app.setPath('userData', process.env.SIGNOS_PROFILE)

if (!app.requestSingleInstanceLock()) app.quit()
else void app.whenReady().then(main)

function main(): void {
  app.setAppUserModelId('com.signos.app')
  Menu.setApplicationMenu(null)

  const store = createStore(app.getPath('userData'), {
    encrypt: (text) => safeStorage.encryptString(text),
    decrypt: (data) => safeStorage.decryptString(data)
  })
  const desktop = createDesktop()
  const server = createServerClient({ baseUrl: __SERVER_URL__, code: store.code, fetch })
  const executor = createExecutor({ desktop, searchEngine: () => store.settings().searchEngine, wait: (ms) => new Promise((r) => setTimeout(r, ms)) })

  let overlay: BrowserWindow
  let panel: BrowserWindow | null = null
  let tray: Tray | null = null
  let quitting = false
  let sessionsLeftToday: number | null = null
  let chosenClip: string | null = null
  let lastTarget: TargetWindow | null = null
  let run = ''

  // Clicking on SignOS takes the focus, so remember where the user was before that.
  setInterval(() => {
    const w = windowInUse()
    if (w) lastTarget = { id: w.id, title: w.title }
  }, 400)

  const windows = () => [overlay, panel].filter((w): w is BrowserWindow => w !== null && !w.isDestroyed())
  const send = (channel: string, value: unknown) => windows().forEach((w) => w.webContents.send(channel, value))

  /** Delay measurements for `tools/latency`. Off unless asked for, and never with any words. */
  const delayLog = process.env.SIGNOS_LOG_DELAYS
  const controller = createController({
    settings: store.settings,
    hasAccess: () => store.code() !== null,
    server: {
      ...server,
      async session(req) {
        const s = await server.session(req)
        sessionsLeftToday = s.sessionsLeftToday
        return s
      }
    },
    captureTarget() {
      const now = windowInUse()
      if (now) lastTarget = { id: now.id, title: now.title }
      return lastTarget && isOpen(lastTarget.id) ? lastTarget : null
    },
    prepare: executor.prepare,
    media: (command: MediaCommand) => overlay.webContents.send('media', command),
    onState(state) {
      send('state', state)
      updateTray(state.listening)
    },
    onEvent(event) {
      if (event === 'connect') run = new Date().toISOString()
      if (delayLog) void appendFile(delayLog, `${JSON.stringify({ t: Date.now(), run: run || 'typed', event })}\n`)
    }
  })

  function secure(w: BrowserWindow): void {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    w.webContents.on('will-attach-webview', (e) => e.preventDefault())
  }
  const webPreferences = { preload: join(here, '..', 'preload', 'index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged }

  function createOverlay(): void {
    const { workArea } = screen.getPrimaryDisplay()
    const { width, height } = overlaySize(store.settings(), workArea.height)
    overlay = new BrowserWindow({
      title: 'SignOS',
      width,
      height,
      x: workArea.x + workArea.width - width - 16,
      y: workArea.y + workArea.height - height - 16,
      minWidth: 280,
      minHeight: 300,
      frame: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      maximizable: false,
      fullscreenable: false,
      show: false,
      icon: join(RESOURCES, 'icon.png'),
      webPreferences: { ...webPreferences, backgroundThrottling: false }
    })
    overlay.setAlwaysOnTop(true, 'screen-saver')
    secure(overlay)
    overlay.on('close', (e) => {
      if (quitting) return
      e.preventDefault()
      hideOverlay()
    })
    overlay.webContents.on('render-process-gone', () => {
      controller.stopListening()
      void overlay.loadURL(`${ORIGIN}/overlay.html`)
    })
    overlay.once('ready-to-show', () => overlay.showInactive())
    void overlay.loadURL(`${ORIGIN}/overlay.html`)
  }
  /** Keeps the corner that is nearest to the screen's bottom right in place. */
  function resizeOverlay(settings: Settings): void {
    const old = overlay.getBounds()
    const { workArea } = screen.getDisplayMatching(old)
    const { width, height } = overlaySize(settings, workArea.height)
    const x = Math.max(workArea.x, Math.min(old.x + old.width, workArea.x + workArea.width) - width)
    const y = Math.max(workArea.y, Math.min(old.y + old.height, workArea.y + workArea.height) - height)
    overlay.setBounds({ x, y, width, height })
  }
  function showOverlay(): void {
    if (overlay.isMinimized()) overlay.restore()
    if (!overlay.isVisible()) overlay.showInactive()
  }
  /** The camera is never on while the overlay is hidden, and nothing runs that the user cannot see. */
  function hideOverlay(): void {
    controller.stopListening()
    overlay.hide()
  }

  function openPanel(page: PanelPage): void {
    if (panel && !panel.isDestroyed()) {
      void panel.loadURL(`${ORIGIN}/panel.html#${page}`)
      if (panel.isMinimized()) panel.restore()
      panel.focus()
      return
    }
    panel = new BrowserWindow({
      title: 'SignOS',
      width: 860,
      height: 700,
      minWidth: 480,
      minHeight: 480,
      show: false,
      icon: join(RESOURCES, 'icon.png'),
      webPreferences
    })
    secure(panel)
    panel.once('ready-to-show', () => panel?.show())
    panel.on('closed', () => {
      panel = null
      pauseHotkey(false)
    })
    void panel.loadURL(`${ORIGIN}/panel.html#${page}`)
  }

  function toggle(): void {
    showOverlay()
    if (controller.getState().listening) controller.stopListening()
    else void controller.startListening()
  }

  let trayListening: boolean | null = null
  function updateTray(listening: boolean): void {
    if (!tray || trayListening === listening) return
    trayListening = listening
    tray.setToolTip(listening ? 'SignOS is watching for signs' : 'SignOS')
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: listening ? 'Stop listening' : 'Start listening', click: toggle },
        { label: 'Show SignOS', click: showOverlay },
        { type: 'separator' },
        { label: 'Settings', click: () => openPanel('settings') },
        { label: 'History', click: () => openPanel('history') },
        { type: 'separator' },
        { label: 'Quit SignOS', click: () => app.quit() }
      ])
    )
  }

  function setHotkey(keys: string): boolean {
    try {
      return globalShortcut.register(keys, toggle)
    } catch {
      return false
    }
  }

  /** Says so on screen if another app has the keys. */
  function useHotkey(): void {
    controller.hotkeyTaken(!setHotkey(store.settings().hotkey))
  }

  function pauseHotkey(paused: boolean): void {
    globalShortcut.unregister(store.settings().hotkey)
    if (!paused) useHotkey()
  }

  function updateSettings(patch: unknown): Result {
    const before = store.settings()
    const wanted = (patch as { hotkey?: unknown } | null)?.hotkey
    if (typeof wanted === 'string' && wanted !== before.hotkey) {
      if (!setHotkey(wanted)) return { ok: false, message: 'Another app already uses those keys. Pick different ones.' }
      globalShortcut.unregister(before.hotkey)
    }
    if (!store.update(patch)) {
      if (typeof wanted === 'string' && wanted !== before.hotkey) {
        globalShortcut.unregister(wanted)
        useHotkey()
      }
      return { ok: false, message: 'That setting could not be saved.' }
    }
    if (typeof wanted === 'string' && wanted !== before.hotkey) controller.hotkeyTaken(false)
    const now = store.settings()
    if (app.isPackaged && now.startWithWindows !== before.startWithWindows) app.setLoginItemSettings({ openAtLogin: now.startWithWindows })
    if (now.compact !== before.compact || now.textSize !== before.textSize) resizeOverlay(now)
    send('settings', now)
    return { ok: true, message: 'Saved.' }
  }

  function sampleClips(): { id: string; title: string }[] {
    try {
      return z.array(z.object({ id: z.string().regex(/^[a-z0-9-]+$/), title: z.string() })).parse(JSON.parse(readFileSync(join(CLIPS, 'clips.json'), 'utf8')))
    } catch {
      return []
    }
  }
  const samplePath = (id: string) => join(CLIPS, `${id}.mp4`)

  /** Everything the pages may ask for. Arguments arrive as `unknown` and are checked here. */
  const text = z.string().max(5000)
  const api: { [K in Exclude<keyof SignosApi, 'onState' | 'onSettings'>]: (...args: unknown[]) => unknown } = {
    getState: controller.getState,
    startListening: controller.startListening,
    stopListening: controller.stopListening,
    startSentence: controller.startSentence,
    endSentence: controller.endSentence,
    confirm: (id) => controller.confirm(OfferId.parse(id)),
    cancel: controller.cancel,
    holdAutoRun: controller.holdAutoRun,
    editTranscript: (t) => controller.editTranscript(text.parse(t)),
    // These also come from the settings window. The question and the countdown are in the overlay.
    submitText(t) {
      const words = text.parse(t)
      showOverlay()
      return controller.submitText(words)
    },
    undo() {
      showOverlay()
      return controller.undo()
    },
    clearHistory: controller.clearHistory,
    sendFeedback: (t) => controller.sendFeedback(text.parse(t)),
    getSettings: store.settings,
    updateSettings,
    async getAccess() {
      if (store.code() && sessionsLeftToday === null) sessionsLeftToday = await server.status().then((s) => s.sessionsLeftToday, () => null)
      return { hasCode: store.code() !== null, sessionsLeftToday }
    },
    async setAccessCode(raw): Promise<Result> {
      const code = CODE.safeParse(raw)
      if (!code.success) return { ok: false, message: 'That does not look like an access code. Check it and try again.' }
      try {
        sessionsLeftToday = (await server.status(code.data)).sessionsLeftToday
      } catch (e) {
        return { ok: false, message: e instanceof ServerError ? e.message : 'The code could not be checked. Try again.' }
      }
      store.setCode(code.data)
      controller.accessChanged()
      return { ok: true, message: 'The code works. You can start signing.' }
    },
    pauseHotkey: (paused) => pauseHotkey(z.boolean().parse(paused)),
    listApps: async () => (await desktop.apps()).map((a) => a.name),
    async chooseTestClip(): Promise<Result> {
      const picked = await dialog.showOpenDialog({ title: 'Pick a video to play in place of the camera', properties: ['openFile'], filters: [{ name: 'Video', extensions: ['mp4', 'webm', 'mov'] }] })
      const path = picked.filePaths[0]
      if (picked.canceled || !path) return { ok: false, message: 'No video was picked.' }
      const problem = await clipProblem(path)
      if (problem) return { ok: false, message: problem }
      chosenClip = path
      controller.useClip({ url: `signos-clip://chosen/${Date.now()}`, synthetic: /^synthetic-/i.test(basename(path)) })
      return { ok: true, message: `${basename(path)} will play in place of the camera.` }
    },
    listSampleClips: () => sampleClips().filter((c) => existsSync(samplePath(c.id))),
    playSampleClip(id): Result {
      const clip = sampleClips().find((c) => c.id === id)
      if (!clip || !existsSync(samplePath(clip.id))) return { ok: false, message: 'That sample clip is missing.' }
      controller.useClip({ url: `signos-clip://sample/${clip.id}`, synthetic: true })
      showOverlay()
      if (!controller.getState().listening) void controller.startListening()
      return { ok: true, message: `Playing "${clip.title}".` }
    },
    useCamera: controller.useCamera,
    openCameraSettings: () => shell.openExternal('ms-settings:privacy-webcam'),
    openPanel: (page) => openPanel(z.enum(['settings', 'shortcuts', 'history', 'onboarding']).parse(page)),
    closePanel: () => panel?.close(),
    hideOverlay
  }

  const fromUs = (e: IpcMainInvokeEvent | IpcMainEvent) => e.senderFrame !== null && e.senderFrame.parent === null && e.senderFrame.url.startsWith(`${ORIGIN}/`)
  ipcMain.handle('signos', (e, name: unknown, ...args: unknown[]) => {
    if (!fromUs(e) || typeof name !== 'string' || !Object.hasOwn(api, name)) throw new Error('not allowed')
    return api[name as keyof typeof api](...args)
  })
  ipcMain.on('media-event', (e, event: unknown) => {
    if (!fromUs(e) || e.sender !== overlay.webContents) return
    const checked = MediaEventSchema.safeParse(event)
    if (checked.success) controller.onMedia(checked.data)
  })

  protocol.handle('signos', (req) => servePage(PAGES, req.url))
  protocol.handle('signos-clip', (req) => {
    const { host, pathname } = new URL(req.url)
    if (host === 'chosen') return serveClip(chosenClip)
    const id = pathname.slice(1)
    return serveClip(host === 'sample' && sampleClips().some((c) => c.id === id) ? samplePath(id) : null)
  })

  // Only our own pages get the camera. Nothing gets the microphone or anything else.
  const ses = session.defaultSession
  ses.setPermissionRequestHandler((contents, permission, done, details) => {
    const kinds = 'mediaTypes' in details ? (details.mediaTypes ?? []) : []
    done(permission === 'media' && contents.getURL().startsWith(`${ORIGIN}/`) && kinds.length > 0 && kinds.every((k) => k === 'video'))
  })
  ses.setPermissionCheckHandler((_, permission, origin, details) => permission === 'media' && origin.replace(/\/$/, '') === ORIGIN && details.mediaType !== 'audio')

  createOverlay()
  tray = new Tray(nativeImage.createFromPath(join(RESOURCES, 'tray.png')))
  tray.on('click', () => (overlay.isVisible() ? hideOverlay() : showOverlay()))
  updateTray(false)
  useHotkey()
  if (!store.settings().onboardingDone) openPanel('onboarding')
  void desktop.apps()

  app.on('second-instance', showOverlay)
  app.on('before-quit', () => {
    quitting = true
    controller.stopListening()
  })
  app.on('will-quit', () => globalShortcut.unregisterAll())
  powerMonitor.on('lock-screen', controller.stopListening)
  powerMonitor.on('suspend', controller.stopListening)
}
