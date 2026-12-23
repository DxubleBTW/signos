/**
 * Film strips of the motion: frames taken right after a step. Dev only; needs the gallery server (see README.md).
 *   npx electron src/renderer/dev/film.mjs [outDir]
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'

const out = resolve(process.argv[2] ?? 'out/film')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
// Several runs at once must not share a cache folder.
app.setPath('userData', resolve('out/electron', String(process.pid)))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})

app.whenReady().then(async () => {
  mkdirSync(out, { recursive: true })
  const open = async (query) => {
    const win = new BrowserWindow({ width: 620, height: 720, show: false, useContentSize: true, webPreferences: { offscreen: true } })
    win.webContents.setFrameRate(60)
    win.webContents.on('console-message', (e) => e.level === 'error' && console.log('error', e.message))
    await win.loadURL(`http://localhost:5199/dev/frame.html?${query}`)
    // Chromium keeps zoom per host.
    win.webContents.setZoomFactor(1)
    win.webContents.debugger.attach('1.3')
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    return {
      strip: async (name, frames, gap) => {
        for (let i = 0; i < frames; i++) {
          const began = Date.now()
          writeFileSync(resolve(out, `${name}-${i}.png`), (await win.webContents.capturePage()).toPNG())
          await wait(Math.max(0, gap - (Date.now() - began)))
        }
      },
      move: (x, y) => win.webContents.sendInputEvent({ type: 'mouseMove', x, y }),
      press: (name) => win.webContents.executeJavaScript(`[...document.querySelectorAll('button')].find((b) => (b.ariaLabel ?? b.textContent).startsWith(${JSON.stringify(name)})).click()`),
      close: () => win.destroy()
    }
  }

  let p = await open('view=overlay&fixture=idle&live=1')
  await wait(2500)
  p.move(415, 652)
  await p.strip('b-hover', 2, 90)
  await p.press('Start listening')
  await p.strip('c-start', 4, 90)
  await wait(1500)
  await p.strip('d-camera', 5, 130)
  p.close()

  p = await open('view=overlay&fixture=review&live=1')
  await wait(700)
  await p.press('Yes')
  await p.strip('e-yes', 9, 170)
  p.close()
  app.quit()
})
