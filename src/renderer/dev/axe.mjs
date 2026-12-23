/**
 * Runs axe-core on every gallery screen. Dev only; needs the gallery server.
 *   AXE=path/to/axe.min.js npx electron src/renderer/dev/axe.mjs
 */
import { readFileSync } from 'node:fs'
import { app, BrowserWindow } from 'electron'

const axe = readFileSync(process.env.AXE, 'utf8')
const ids = [...readFileSync('src/renderer/dev/fixtures.ts', 'utf8').matchAll(/\{ id: '([^']+)', (page|title)/g)].map((m) => [m[2] === 'page' ? 'panel' : 'overlay', m[1]])

app.disableHardwareAcceleration()
app.on('window-all-closed', () => {})
app.whenReady().then(async () => {
  let found = 0
  for (const theme of ['jelly', 'github-light'])
    for (const [view, id] of ids) {
      const win = new BrowserWindow({ width: view === 'panel' ? 860 : 400, height: 700, show: false, webPreferences: { offscreen: true } })
      await win.loadURL(`http://localhost:5199/dev/frame.html?view=${view}&fixture=${id}&theme=${theme}&still=1`)
      await new Promise((r) => setTimeout(r, 900))
      await win.webContents.executeJavaScript(axe + ';0')
      const { violations } = await win.webContents.executeJavaScript(`axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }).then((r) => ({ violations: r.violations.map((v) => [v.id, v.help, v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).slice(0, 3)]) }))`)
      for (const v of violations) {
        found++
        console.log(theme, view, id, JSON.stringify(v))
      }
      win.destroy()
    }
  console.log(ids.length * 2, 'screens,', found, 'problems')
  app.quit()
})
