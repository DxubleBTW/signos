/**
 * Acts on gallery screens and takes a picture after each step. Dev only; needs the gallery server (see README.md).
 *   npx electron src/renderer/dev/act.mjs [outDir]
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'

const outDir = resolve(process.argv[2] ?? 'out/act')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
/** The thumbs up from thumb.test.ts, on a 4:3 picture. */
const numbers = JSON.parse(`[${/thumb_up: read\(\[(.*?)\]/.exec(readFileSync(resolve('src/realtime/thumb.test.ts'), 'utf8'))[1]}]`)
const THUMB_UP = Array.from({ length: 21 }, (_, i) => ({ x: numbers[i * 2] / (4 / 3), y: numbers[i * 2 + 1] }))

// Several runs at once must not share a cache folder.
app.setPath('userData', resolve('out/electron', String(process.pid)))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  mkdirSync(outDir, { recursive: true })
  const open = async (query, w = 620, h = 720) => {
    const win = new BrowserWindow({ width: w, height: h, show: false, useContentSize: true, webPreferences: { offscreen: true } })
    const errors = []
    win.webContents.on('console-message', (e) => e.level === 'error' && errors.push(e.message))
    await win.loadURL(`http://localhost:5199/dev/frame.html?${query}`)
    win.webContents.setZoomFactor(1)
    win.webContents.debugger.attach('1.3')
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    await wait(1200)
    return {
      errors,
      run: (code) => win.webContents.executeJavaScript(code),
      move: (x, y) => win.webContents.sendInputEvent({ type: 'mouseMove', x, y }),
      click: (x, y) => ['mouseDown', 'mouseUp'].forEach((type) => win.webContents.sendInputEvent({ type, x, y, button: 'left', clickCount: 1 })),
      shot: async (name) => writeFileSync(resolve(outDir, `${name}.png`), (await win.webContents.capturePage()).toPNG()),
      close: () => win.destroy()
    }
  }

  let p = await open('view=overlay&fixture=idle&live=1')
  await p.shot('01-idle')
  p.move(415, 652)
  await wait(500)
  await p.shot('02-start-hover')
  await p.run(`[...document.querySelectorAll('button')].find((b) => b.textContent === 'Start listening').click()`)
  await wait(500)
  await p.shot('03-connecting')
  await wait(2420)
  await p.shot('04-camera-opens')
  p.close()

  p = await open('view=overlay&fixture=signing')
  await wait(2500)
  await p.shot('05-signing')
  p.close()

  p = await open('view=overlay&fixture=confirm&still=1&live=1')
  // Stop the real tracker's answers from mixing in.
  await p.run(`window.hold = setInterval(() => window.showHands({ seen: 1, motion: 0, hands: [${JSON.stringify(THUMB_UP)}] }), 30); 0`)
  await wait(600)
  await p.shot('06-thumb-held')
  await wait(900)
  await p.run('clearInterval(window.hold)')
  console.log('after the thumb:', await p.run(`document.querySelector('h1').textContent + ' | ' + document.querySelector('.card').innerText.replace(/\\n/g, ' ')`))
  p.close()

  p = await open('view=overlay&fixture=review&live=1&still=1')
  const at = await p.run(`(() => { const b = document.querySelectorAll('.word')[1].getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2].map(Math.round) })()`)
  p.click(...at)
  await wait(300)
  await p.shot('07-one-word')
  p.close()

  p = await open('view=panel&fixture=onboarding', 900, 680)
  const press = (text) => p.run(`[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(text)}).click()`)
  await p.shot('08-onboarding')
  await press('Next')
  await wait(400)
  // The camera is a canvas here.
  await p.run(`navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); setInterval(() => { x.fillStyle = '#8a9298'; x.fillRect(0, 0, 640, 480) }, 50); return c.captureStream(20) }; 0`)
  await press('Turn on my camera')
  await wait(800)
  const OPEN = [0,0,-.36,-.2,-.66,-.46,-.9,-.72,-1.1,-.94,-.36,-.96,-.44,-1.4,-.48,-1.68,-.51,-1.92,-.06,-1,-.07,-1.5,-.07,-1.82,-.07,-2.08,.23,-.95,.31,-1.4,.35,-1.7,.38,-1.94,.5,-.82,.64,-1.15,.72,-1.37,.79,-1.57]
  const hand = (x, y) => Array.from({ length: 21 }, (_, i) => ({ x: x + OPEN[i * 2] * 0.12, y: y + OPEN[i * 2 + 1] * 0.16 }))
  const show = async (h, ms) => {
    await p.run(`window.hold = setInterval(() => window.showHands({ seen: 1, motion: 0, hands: [${JSON.stringify(h)}] }), 20); 0`)
    await wait(ms)
    await p.run('clearInterval(window.hold)')
  }
  await show(hand(0.5, 0.75), 1000)
  await show(hand(0.15, 0.4), 300)
  await show(hand(0.88, 1.15), 300)
  await p.shot('09-corners')
  await press('Next')
  await press('Next')
  await wait(400)
  await press('Change shortcut key')
  await wait(200)
  await p.run(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', code: 'ShiftLeft', ctrlKey: true, shiftKey: true, bubbles: true }))`)
  await wait(200)
  await p.shot('10-keys')
  await press('Next')
  await wait(500)
  console.log('wider than the window:', await p.run(`JSON.stringify([...document.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + '.' + e.className + ' ' + e.textContent.slice(0, 20)))`))
  await p.shot('11-try')
  p.close()

  p = await open('view=panel&fixture=shortcuts', 900, 680)
  await press('Add a shortcut')
  await wait(300)
  await p.shot('12-shortcut')
  console.log('errors:', p.errors.length ? p.errors : 'none')
  p.close()
  app.quit()
})
