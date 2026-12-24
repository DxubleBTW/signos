/**
 * Runs axe-core on every gallery screen. Dev only; needs the gallery server.
 *   npx electron src/renderer/dev/axe.mjs [theme ...]
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { app, BrowserWindow } from 'electron'

const axe = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
/** And three that take a click. */
const CLICKS = [['overlay', 'idle', '[aria-expanded]'], ['overlay', 'ready', '.bar-buttons .square'], ['overlay', 'confirm', '.links .link']]
const ids = [...readFileSync('src/renderer/dev/fixtures.ts', 'utf8').matchAll(/\{ id: '([^']+)', (page|title)/g)].map((m) => [m[2] === 'page' ? 'panel' : 'overlay', m[1]]).concat(CLICKS)
/** PART=1/4 checks the first of four parts, so that they can run at the same time. */
const [part, parts] = (process.env.PART ?? '1/1').split('/').map(Number)
const mine = ids.filter((_, i) => i % parts === part - 1)

// Several runs at once must not share a cache folder.
app.setPath('userData', resolve('out/electron', String(process.pid)))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  let found = 0
  for (const theme of process.argv.slice(2).length ? process.argv.slice(2) : ['light', 'nord'])
    for (const [view, id, click] of mine) {
      const win = new BrowserWindow({ width: view === 'panel' ? 860 : 620, height: 700, show: false, webPreferences: { offscreen: true } })
      await win.loadURL(`http://localhost:5199/dev/frame.html?view=${view}&fixture=${id}&theme=${theme}&still=1`)
      await new Promise((r) => setTimeout(r, 900))
      if (click) await win.webContents.executeJavaScript(`document.querySelector('${click}').click()`)
      await win.webContents.executeJavaScript(axe + ';0')
      const { violations } = await win.webContents.executeJavaScript(`axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then((r) => ({ violations: r.violations.map((v) => [v.id, v.help, v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).slice(0, 3)]) }))`)
      for (const v of violations) {
        found++
        console.log(theme, view, id, JSON.stringify(v))
      }
      win.destroy()
    }
  console.log(mine.length, 'screens each,', found, 'problems')
  app.quit()
})
