/**
 * Drives the real app from start to finish without any paid call: a mock SignOS server, and a second WebRTC peer that
 * stands in for Sign-Speak. The app gets its own settings folder and types only into a window this script opens.
 * Run: npm run e2e
 */
import { spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PORT, page, sleep } from './drive'
import koffi from 'koffi'
import * as win from '../src/main/windows/user32'

const user32 = koffi.load('user32.dll')
koffi.struct('E2EPOINT', { x: 'long', y: 'long' })
const windowFromPoint = user32.func('void* __stdcall WindowFromPoint(E2EPOINT p)')
const ancestor = user32.func('void* __stdcall GetAncestor(void* hwnd, uint32 flags)')
/** The window that would get a click at this place on the screen. */
const clicked = (x: number, y: number) => koffi.address(ancestor(windowFromPoint({ x: Math.round(x), y: Math.round(y) }), 2))

const profile = mkdtempSync(join(tmpdir(), 'signos-e2e-'))
const typed = join(profile, 'typed.txt')

const seen: { path: string; body: unknown }[] = []
const server = createServer((req, res) => {
  const parts: Buffer[] = []
  req.on('data', (d: Buffer) => parts.push(d))
  req.on('end', () => {
    const body = parts.length ? (JSON.parse(Buffer.concat(parts).toString()) as { text?: string }) : null
    seen.push({ path: req.url!, body })
    const answer = (status: number, value: unknown) => res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value))
    if (req.headers.authorization !== 'Bearer E2E-CODE-1') return answer(401, { error: { code: 'bad_code', message: 'That access code is not right.' } })
    if (req.url === '/v1/status') return answer(200, { ok: true, sessionsLeftToday: 9 })
    if (req.url === '/v1/session') return answer(200, { clientSecret: 's8k_cs_mock', expiresAt: 0, iceServers: [], maxSeconds: 600, sessionsLeftToday: 8 })
    if (req.url === '/v1/interpret') return answer(200, { action: /louder/.test(body?.text ?? '') ? { type: 'volume', change: 'up' } : null })
    return answer(200, { ok: true })
  })
}).listen(8798, '127.0.0.1')

const form = `
Add-Type -AssemblyName System.Windows.Forms
$f = New-Object Windows.Forms.Form; $f.Text = 'SignOS check window'; $f.Width = 500; $f.StartPosition = 'Manual'; $f.Left = 80; $f.Top = 80
$t = New-Object Windows.Forms.TextBox; $t.Dock = 'Fill'; $t.Multiline = $true; $t.Font = New-Object Drawing.Font('Segoe UI', 16); $f.Controls.Add($t)
$t.Add_TextChanged({ [IO.File]::WriteAllText('${typed}', $t.Text) })
$f.Add_Shown({ $f.Activate() }); [void]$f.ShowDialog()`
const target = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', form])

const electron = createRequire(import.meta.url)('electron') as unknown as string
const app = spawn(electron, [join('out-mock', 'main', 'index.js'), '--use-fake-device-for-media-stream', `--remote-debugging-port=${PORT}`], {
  env: { ...process.env, SIGNOS_PROFILE: profile, SIGNOS_LOG_DELAYS: join(profile, 'delays.jsonl') },
  stdio: ['ignore', 'inherit', 'inherit']
})

let failed = 0
function check(name: string, ok: boolean, detail: unknown = ''): void {
  if (!ok) failed++
  console.log(ok ? 'pass' : 'FAIL', name, ok ? '' : JSON.stringify(detail))
}

type S = Record<string, any>
try {
  const overlay = await page('overlay.html')
  const state = () => overlay.run<S>('window.signos.getState()')
  const until = async (test: (s: S) => boolean, ms = 8000): Promise<S> => {
    const end = Date.now() + ms
    let s = await state()
    while (!test(s) && Date.now() < end) {
      await sleep(50)
      s = await state()
    }
    return s
  }
  const sign = (text: string) => overlay.run(`void window.mockSign(${JSON.stringify(text)})`)

  const panel = await page('panel.html')
  await sleep(700)
  await panel.shot('01-onboarding')
  await overlay.shot('02-no-code')

  // Only the card may take clicks. The rest of the window is clear, and what is behind it must stay usable.
  await sleep(600)
  const place = await overlay.run<{ x: number; y: number; top: number; bottom: number; k: number }>(
    `(() => { const c = document.querySelector('.card').getBoundingClientRect(); return { x: screenX + innerWidth / 2, y: screenY, top: c.top, bottom: c.bottom, k: devicePixelRatio } })()`
  )
  const hit = (y: number) => clicked(place.x * place.k, (place.y + y) * place.k)
  const card = hit((place.top + place.bottom) / 2)
  check('only the card takes clicks, not the clear part of the window above it', hit(place.top + 4) === card && hit(place.top - 60) !== card && hit(20) !== card, place)
  check('starts in practice mode without a code', (await state()).mode === 'practice')
  check('pages cannot reach Node', (await overlay.run('typeof require + typeof process')) === 'undefinedundefined')
  check('a wrong code is refused', !(await overlay.run<S>(`window.signos.setAccessCode('WRONG-CODE')`)).ok)
  check('the right code is accepted', (await overlay.run<S>(`window.signos.setAccessCode('E2E-CODE-1')`)).ok)
  await overlay.run('window.signos.closePanel()')

  let w
  for (let i = 0; i < 50 && !w; i++, await sleep(100)) w = win.listWindows().find((x) => x.title === 'SignOS check window')
  const focused = await win.focus(w!.id)
  await sleep(600)
  const front = win.windowInUse()
  check('the check window is in front', focused && front?.id === w!.id, { focused, front: front && [front.program, front.title.length] })

  await overlay.run('window.signos.startListening()')
  let s = await until((x) => ['ready', 'failed'].includes(x.phase))
  check('connects over WebRTC with the camera', s.phase === 'ready', s)
  check('told the server about the call', seen.some((r) => r.path === '/v1/calls'))
  await sleep(800)
  await overlay.shot('03-ready')

  void sign('Type see you at noon.')
  s = await until((x) => x.phase === 'signing' && x.transcript.text.length > 5)
  check('words show up while signing', s.phase === 'signing' && !s.transcript.final, s.transcript)
  s = await until((x) => ['confirm', 'review', 'unclear'].includes(x.phase))
  check('typing asks first and shows the text', s.phase === 'confirm' && s.action?.title === 'Type "see you at noon."' && s.targetWindow === 'SignOS check window', [s.action, s.targetWindow])
  s = await until((x) => x.avatarSigning, 3000)
  check('the avatar signs the action', s.avatarSigning)
  await sleep(300)
  await overlay.shot('04-type')
  const playing = await overlay.run<number>(`document.querySelector('.avatar video')?.videoWidth ?? 0`)
  check('the avatar video arrives', playing > 0, playing)
  const offer = s.action.id as number
  await overlay.run(`window.signos.confirm(${offer - 1})`)
  check('a Yes for another question does nothing', (await state()).phase === 'confirm')
  await overlay.run(`void window.signos.confirm(${offer})`)
  s = await until((x) => ['done', 'failed'].includes(x.phase), 9000)
  await sleep(200)
  check('runs after Yes and types in the right window', s.phase === 'done' && readFileSync(typed, 'utf8') === 'see you at noon.', s.message)
  await overlay.shot('05-done')

  await until((x) => x.phase === 'ready')
  void sign('Make it a bit louder in here.')
  s = await until((x) => x.phase === 'confirm')
  check('a guess by Claude waits for Yes', s.action?.by === 'claude' && s.autoRunAt === null, s.action)
  await sleep(300)
  await overlay.shot('06-claude')
  void sign('No.')
  s = await until((x) => x.phase === 'ready')
  check('a signed no drops it', s.history[0]?.outcome === 'cancelled', s.history[0])

  void sign("Don't close SignOS check window.")
  s = await until((x) => ['unclear', 'confirm', 'review'].includes(x.phase))
  check('"don\'t" never becomes an action', s.phase === 'unclear', s)
  await overlay.shot('07-unclear')
  await overlay.run('window.signos.cancel()')

  void sign('Close SignOS check window.')
  s = await until((x) => ['confirm', 'unclear'].includes(x.phase))
  check('closing asks first', s.phase === 'confirm' && s.action.warnings.length > 0, s)
  await sleep(400)
  await overlay.shot('08-confirm')
  await sleep(6500)
  check('and still waits after 7 seconds', (await state()).phase === 'confirm' && win.isOpen(w!.id))
  void sign('Yes.')
  s = await until((x) => ['done', 'failed'].includes(x.phase))
  check('a signed yes closes it', s.phase === 'done' && !win.isOpen(w!.id), s.message)

  await overlay.run(`window.mockEvent({ type: 'error', fatal: true, error: { code: 'overloaded' } })`)
  s = await until((x) => x.mode === 'upload')
  check('falls back to recording when live reading fails', s.mode === 'upload' && s.listening, s)
  await sleep(500)
  await overlay.shot('09-fallback')
  await overlay.run('window.signos.stopListening()')
  s = await until((x) => x.phase === 'idle')
  check('stops', !s.listening)
  await sleep(300)
  check('the camera is off after stopping', await overlay.run(`[...document.querySelectorAll('video')].every((v) => !v.srcObject)`))
  await overlay.shot('10-idle')

  for (const p of ['settings', 'shortcuts', 'history']) {
    await overlay.run(`window.signos.openPanel('${p}')`)
    const pg = await page(`panel.html#${p}`)
    await sleep(700)
    await pg.shot(`11-${p}`)
    check(`no errors in ${p}`, pg.errors.length === 0, pg.errors)
  }
  check('no errors in the overlay', overlay.errors.length === 0, overlay.errors)
  console.log(readFileSync(join(profile, 'delays.jsonl'), 'utf8').split('\n').length - 1, 'delay events logged')
} catch (e) {
  failed++
  console.log('FAIL', e)
}
app.kill()
target.kill()
server.close()
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
