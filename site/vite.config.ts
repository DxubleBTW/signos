import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

const app = resolve(import.meta.dirname, '..', 'src')

export default defineConfig({
  plugins: [react()],
  /** The site runs the app's own rule code, so the simulation cannot drift from the app. `zod` comes from the site. */
  resolve: {
    alias: {
      '@shared': resolve(app, 'shared'),
      '@engine': resolve(app, 'engine'),
      '@app': resolve(app, 'renderer/lib'),
      '@realtime': resolve(app, 'realtime'),
      zod: resolve(import.meta.dirname, 'node_modules/zod'),
      '@mediapipe/tasks-vision': resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision')
    }
  },
  /** False when the git-ignored test clips were not copied. The page then shows the drawn hands alone. */
  define: { __HAS_CLIPS__: JSON.stringify(existsSync(resolve(import.meta.dirname, 'public/media/open-notepad.mp4'))) },
  server: { port: 5310, strictPort: true, fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  ssr: { noExternal: [/^@astryxdesign\//] },
  test: { include: ['tests/unit/**/*.test.{ts,tsx}'] }
})
