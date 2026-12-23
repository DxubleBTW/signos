// Builds the app with a stand-in for Sign-Speak, for `npm run e2e`. Never packaged.
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'

execFileSync(process.execPath, ['node_modules/electron-vite/bin/electron-vite.js', 'build', '--outDir', resolve('out-mock')], {
  stdio: 'inherit',
  env: { ...process.env, VITE_MOCK: '1', SIGNOS_SERVER_URL: 'http://127.0.0.1:8798' }
})
