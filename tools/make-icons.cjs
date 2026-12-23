// Draws the app icon in every size Windows needs. Run: npx electron tools/make-icons.cjs
const { app, BrowserWindow } = require('electron')
const { writeFileSync } = require('node:fs')
const { join } = require('node:path')

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#00666B"/><text x="32" y="32" dy="0.35em" text-anchor="middle" font-family="Segoe UI" font-size="40" font-weight="700" fill="#fff">S</text></svg>`
const out = join(__dirname, '..', 'resources')

app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false })
  await w.loadURL('data:text/html,<canvas></canvas>')
  const draw = async (size) => {
    const url = await w.webContents.executeJavaScript(`new Promise((done, fail) => {
      const img = new Image(); img.onerror = fail
      img.onload = () => { const c = document.querySelector('canvas'); c.width = c.height = ${size}; const x = c.getContext('2d'); x.clearRect(0,0,${size},${size}); x.drawImage(img,0,0,${size},${size}); done(c.toDataURL('image/png')) }
      img.src = 'data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}'
    })`)
    return Buffer.from(url.split(',')[1], 'base64')
  }
  const sizes = [16, 24, 32, 48, 64, 128, 256]
  const images = []
  for (const s of sizes) images.push(await draw(s))
  const head = Buffer.alloc(6 + 16 * sizes.length)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(sizes.length, 4)
  let at = head.length
  sizes.forEach((s, i) => {
    const o = 6 + 16 * i
    head[o] = head[o + 1] = s === 256 ? 0 : s
    head.writeUInt16LE(1, o + 4)
    head.writeUInt16LE(32, o + 6)
    head.writeUInt32LE(images[i].length, o + 8)
    head.writeUInt32LE(at, o + 12)
    at += images[i].length
  })
  writeFileSync(join(out, 'icon.ico'), Buffer.concat([head, ...images]))
  writeFileSync(join(out, 'icon.png'), images.at(-1))
  writeFileSync(join(out, 'tray.png'), images[2])
  app.quit()
})
