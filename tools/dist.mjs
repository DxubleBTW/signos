// Builds the installer, then looks through every file in it for a key.
//   SIGNOS_SERVER_URL=https://... npm run dist
//   npm run dist -- --local      (for a check on this PC, uses 127.0.0.1:8787)
import { execFileSync, execSync, spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const local = process.argv.includes('--local')
const url = local ? 'http://127.0.0.1:8787' : process.env.SIGNOS_SERVER_URL
if (!url || (!local && !/^https:\/\/[^/]+$/.test(url))) throw new Error('Set SIGNOS_SERVER_URL to the hosted server, such as https://signos.example.workers.dev, with no slash at the end.')

const run = (command) => execSync(command, { cwd: root, stdio: 'inherit', env: { ...process.env, SIGNOS_SERVER_URL: url } })

const PARTS = {
  'MediaPipe Tasks Vision and the hand landmark model (Google)': '@mediapipe/tasks-vision',
  'Koffi (Niels Martignène)': 'koffi',
  React: 'react',
  'React DOM': 'react-dom',
  Scheduler: 'scheduler',
  Zod: 'zod',
  'Phosphor Icons (Phosphor Icons)': '@phosphor-icons/core'
}
const notices = Object.entries(PARTS).map(([title, name]) => {
  const dir = join(root, 'node_modules', name)
  const texts = readdirSync(dir).filter((f) => /^(license|notice)/i.test(f)).sort()
  if (!texts.length) throw new Error(`No license file for ${name}`)
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  return [`${title}, ${version}`, ...texts.map((f) => readFileSync(join(dir, f), 'utf8').trim())].join('\n\n')
})
writeFileSync(join(root, 'THIRD-PARTY.txt'), `SignOS includes these parts made by others. Electron and Chromium have their own license files next to SignOS.exe.\n\n${notices.join(`\n\n${'='.repeat(78)}\n\n`)}\n`)

rmSync(join(root, 'release'), { recursive: true, force: true })
run('npm run build')
run('npx electron-builder --win --publish never')

// A file missing from the package only shows when the packaged app starts, so start it with empty settings.
// Page processes exist only once the bar and the first-start window have opened.
const profile = mkdtempSync(join(tmpdir(), 'signos-start-'))
const { ELECTRON_RUN_AS_NODE: _, ...env } = process.env
const started = spawn(join(root, 'release', 'win-unpacked', 'SignOS.exe'), [`--user-data-dir=${profile}`], { env, stdio: 'ignore' })
const pages = () =>
  Number(execFileSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process -Filter "Name='SignOS.exe'" | Where-Object { $_.ParentProcessId -eq ${started.pid} -and $_.CommandLine -like '*--type=renderer*' }).Count`], { encoding: 'utf8' }))
let open = 0
for (const end = Date.now() + 30_000; open === 0 && Date.now() < end; ) open = pages()
try {
  execSync(`taskkill /F /T /PID ${started.pid}`, { stdio: 'ignore' })
} catch {}
if (open === 0) throw new Error('The packaged app did not open a window. Start release/win-unpacked/SignOS.exe to see why.')
console.log('The packaged app starts.')

// The key check. Values are never printed.
const secrets = ['sk-ant-', 'SIGN_SPEAK_API_KEY', 'ANTHROPIC_API_KEY']
if (existsSync(join(root, '.env')))
  for (const line of readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const value = line.match(/^\s*[A-Z_]+\s*=\s*["']?([^"'\s]{12,})/)?.[1]
    if (value) secrets.push(value)
  }
const files = (dir) => readdirSync(dir, { recursive: true }).map((f) => join(dir, f)).filter((f) => statSync(f).isFile())
const unpacked = files(join(root, 'release', 'win-unpacked'))
let bad = 0
for (const f of unpacked) {
  const data = readFileSync(f)
  secrets.forEach((s, i) => {
    if (data.includes(s) || data.includes(Buffer.from(s, 'utf16le'))) {
      bad++
      console.error(`Found secret pattern ${i} in ${f}`)
    }
  })
}
if (bad) {
  rmSync(join(root, 'release'), { recursive: true, force: true })
  throw new Error('The installer was deleted because it held a key or a key name.')
}
console.log(`Checked ${unpacked.length} files for ${secrets.length} patterns: none found. Server: ${url}`)
