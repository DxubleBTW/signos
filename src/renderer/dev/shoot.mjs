/**
 * Screenshots of every gallery frame, using Electron's own Chromium. Dev only.
 *   1. npx vite --config src/renderer/dev/vite.config.ts
 *   2. npx electron src/renderer/dev/shoot.mjs [outDir] [filter,exact-name$]
 * Writes PNGs to outDir (default: out/screens). Also shoots dark, largest text, forced colors and 200% zoom.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'

const BASE = process.env.GALLERY_URL ?? 'http://localhost:5199/dev/frame.html'
const outDir = resolve(process.argv[2] ?? 'out/screens')
const filter = process.argv[3] ?? ''

const OVERLAY = [
  'idle', 'idle-message', 'practice', 'connecting', 'waiting', 'waiting-unknown', 'ready', 'ready-message', 'ready-byhand',
  'upload', 'signing-empty', 'signing', 'signing-byhand', 'synthetic', 'clip-file', 'finishing', 'thinking', 'review',
  'review-wait', 'review-answer', 'review-edited', 'confirm-typed', 'confirm-long', 'idle-hotkey', 'confirm', 'confirm-type', 'confirm-claude', 'confirm-moves',
  'confirm-shortcut', 'running', 'done', 'unclear', 'unclear-alike', 'unclear-plain', 'failed-retry', 'failed-settings', 'failed-camera',
  'failed-action'
]
const PANEL = ['settings', 'settings-hotkey', 'settings-nocode', 'signs', 'signs-empty', 'shortcuts', 'shortcuts-empty', 'history', 'history-empty', 'onboarding']

const jobs = []
for (const f of OVERLAY) jobs.push({ name: `overlay-${f}`, view: 'overlay', fixture: f, w: 620, h: 720 })
for (const f of ['ready', 'review', 'confirm', 'unclear', 'confirm-shortcut']) {
  jobs.push({ name: `overlay-${f}-dark`, view: 'overlay', fixture: f, w: 620, h: 720, theme: 'dark' })
  jobs.push({ name: `overlay-${f}-big`, view: 'overlay', fixture: f, w: 620, h: 720, bigPicture: true })
  jobs.push({ name: `overlay-${f}-largest`, view: 'overlay', fixture: f, w: 806, h: 936, size: 'largest' })
  jobs.push({ name: `overlay-${f}-zoom200`, view: 'overlay', fixture: f, w: 620, h: 720, zoom: 2 })
  jobs.push({ name: `overlay-${f}-forced`, view: 'overlay', fixture: f, w: 620, h: 720, forced: true })
}
// Screens that take a click or two.
const CLICKS = {
  more: ['idle', '[aria-expanded]'],
  clips: ['idle', '[aria-expanded]', '.try .link'],
  typing: ['ready', '.bar-buttons .square'],
  editing: ['confirm', '.links .link'],
  'editing-word': ['confirm', '.word:last-child'],
  practice: ['onboarding', '.onboarding-nav button'],
  code: ['onboarding', '.onboarding-nav button', '.onboarding-nav button'],
  hotkey: ['onboarding', '.onboarding-nav button', '.onboarding-nav button', '.onboarding-nav button'],
  try: ['onboarding', '.onboarding-nav button', '.onboarding-nav button', '.onboarding-nav button', '.onboarding-nav button'],
  'new-shortcut': ['shortcuts', '.primary']
}
for (const [name, [fixture, ...clicks]] of Object.entries(CLICKS)) {
  const view = OVERLAY.includes(fixture) ? 'overlay' : 'panel'
  jobs.push({ name: `click-${name}`, view, fixture, clicks, ...(view === 'overlay' ? { w: 620, h: 720 } : { w: 900, h: 680 }) })
}
for (const f of PANEL) {
  jobs.push({ name: `panel-${f}`, view: 'panel', fixture: f, w: 900, h: 680, full: true })
  jobs.push({ name: `panel-${f}-small`, view: 'panel', fixture: f, w: 640, h: 480 })
}
jobs.push({ name: 'panel-settings-dark', view: 'panel', fixture: 'settings', w: 900, h: 680, theme: 'dark' })
jobs.push({ name: 'panel-settings-zoom200', view: 'panel', fixture: 'settings', w: 640, h: 480, zoom: 2 })

for (const [, id] of readFileSync('src/shared/looks.ts', 'utf8').matchAll(/\{ id: '([^']+)'/g)) jobs.push({ name: `look-${id}`, view: 'overlay', fixture: 'confirm', w: 620, h: 720, theme: id })

// Several runs at once must not share a cache folder.
app.setPath('userData', resolve('out/electron', String(process.pid)))
app.disableHardwareAcceleration()
// Each shot closes its window. Keep the app running between them.
app.on('window-all-closed', () => {})

async function shoot(job) {
  const win = new BrowserWindow({ width: job.w, height: job.h, show: false, useContentSize: true, webPreferences: { offscreen: true } })
  try {
    win.webContents.setFrameRate(30)
    const q = new URLSearchParams({ view: job.view, fixture: job.fixture, theme: job.theme ?? 'light', size: job.size ?? 'normal', still: '1', ...(job.bigPicture ? { big: '1' } : {}) })
    await win.loadURL(`${BASE}?${q}`)
    // Offscreen windows report reduced motion, whatever Windows says.
    win.webContents.debugger.attach('1.3')
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', {
      features: [
        { name: 'prefers-reduced-motion', value: job.reduced ? 'reduce' : 'no-preference' },
        ...(job.forced ? [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-color-scheme', value: 'dark' }] : [])
      ]
    })
    // Chromium keeps zoom per host, so set it on every shot.
    win.webContents.setZoomFactor(job.zoom ?? 1)
    await new Promise((r) => setTimeout(r, job.view === 'overlay' ? 2600 : 900))
    for (const css of job.clicks ?? []) {
      await win.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(css)}).click()`)
      await new Promise((r) => setTimeout(r, 600))
    }
    if (job.full) {
      const height = await win.webContents.executeJavaScript('document.documentElement.scrollHeight')
      win.setContentSize(job.w, Math.min(4000, Math.max(job.h, height)))
      await new Promise((r) => setTimeout(r, 500))
    }
    const image = await win.webContents.capturePage()
    writeFileSync(resolve(outDir, `${job.name}.png`), image.toPNG())
    console.log('shot', job.name)
  } finally {
    win.destroy()
  }
}

app.whenReady().then(async () => {
  mkdirSync(outDir, { recursive: true })
  for (const job of jobs.filter((j) => filter.split(',').some((f) => (f.endsWith('$') ? j.name === f.slice(0, -1) : j.name.includes(f))))) {
    // The dev server may reload once while it prepares dependencies, so try twice.
    const once = () =>
      Promise.race([shoot(job), new Promise((_, reject) => setTimeout(() => reject(new Error('timed out')), 20000))])
    try {
      await once()
    } catch {
      await new Promise((r) => setTimeout(r, 1500))
      await once().catch((err) => console.error('failed', job.name, err.message))
    }
  }
  app.quit()
})
