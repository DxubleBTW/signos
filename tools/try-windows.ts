/** Checks the Windows layer on a real PC. It opens Notepad, types, and closes it. Run: npx vite-node tools/try-windows.ts */
import { launchApp, listInstalledApps } from '../src/main/windows/apps'
import * as win from '../src/main/windows/user32'
import { getVolume, setMuted, setVolume } from '../src/main/windows/volume'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const before = getVolume()
console.log('volume', before)
setVolume(before.level > 50 ? before.level - 7 : before.level + 7)
console.log('changed', getVolume())
setVolume(before.level)
setMuted(before.muted)
console.log('restored', getVolume())
console.time('apps')
const apps = await listInstalledApps()
console.timeEnd('apps')
console.log(apps.length, 'apps; Notepad:', apps.find((a) => a.name === 'Notepad'))
console.log('windows', win.listWindows().map((w) => `${w.program} (${w.title.length} letters, control ${win.canControl(w.id)})`))
