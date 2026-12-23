/** Checks focus, typing, keys and closing against a throwaway window that it opens itself. Run: npx tsx tools/try-typing.ts */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import * as win from '../src/main/windows/user32'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const dir = mkdtempSync(join(tmpdir(), 'signos-try-'))
const out = join(dir, 'typed.txt')
const keys = join(dir, 'keys.txt')
const form = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'SignOS typing check'; $f.Width = 500
$t = New-Object Windows.Forms.TextBox; $t.Dock = 'Fill'; $t.Multiline = $true; $f.Controls.Add($t)
$t.Add_TextChanged({ [IO.File]::WriteAllText('${out}', $t.Text) })
$t.Add_KeyDown({ [IO.File]::AppendAllText('${keys}', $_.KeyData.ToString() + ';') }); $f.Add_Shown({ $f.Activate() }); [void]$f.ShowDialog()`
const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', form])
const before = win.windowInUse()
let target
for (let i = 0; i < 100 && !target; i++) {
  await sleep(100)
  target = win.listWindows().find((w) => w.title === 'SignOS typing check')
}
if (!target) throw new Error('the test window did not open')
const text = 'See you at noon, 50% off! Ñandú café 👋 "quotes" {braces} +^%~'
const go = new AbortController().signal
const results: Record<string, unknown> = { focus: await win.focus(target.id) }
results.typed = (await win.type(target.id, text, go)) === text.length
await sleep(300)
results.exact = readFileSync(out, 'utf8') === text
rmSync(keys, { force: true })
await win.press('select_all', target.id, go)
await win.press('undo', target.id, go)
await win.press('go_back', target.id, go)
results.stillInFront = win.windowInUse()?.id === target.id
await sleep(200)
results.keys = readFileSync(keys, 'utf8')
if (before) results.focusBack = await win.focus(before.id)
results.typeRefusedWhenBehind = before ? (await win.type(target.id, 'nope', go)) === 0 : 'skipped'
win.close(target.id)
await sleep(600)
results.closed = !win.isOpen(target.id)
console.log(results)
child.kill()
rmSync(dir, { recursive: true, force: true })
process.exit(0)
