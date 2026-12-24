import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

const app = resolve(import.meta.dirname, '..', 'src')

/** /details and /live without the ending, as Cloudflare serves them. */
const cleanUrls: Plugin = {
  name: 'clean-urls',
  configureServer: (server) =>
    void server.middlewares.use((req, _res, next) => {
      req.url = req.url?.replace(/^\/(details|live)(?=$|[?#])/, '/$1.html')
      next()
    })
}

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), cleanUrls],
  /** The site runs the app's own rule code, so the simulation cannot drift from the app. `zod` comes from the site. */
  resolve: {
    alias: {
      '@shared': resolve(app, 'shared'),
      '@engine': resolve(app, 'engine'),
      '@app': resolve(app, 'renderer/lib'),
      '@realtime': resolve(app, 'realtime'),
      '@main': resolve(app, 'main'),
      // The live test runs the app's controller in the page. It takes one function from here.
      'node:crypto': resolve(import.meta.dirname, 'src/live/crypto.ts'),
      zod: resolve(import.meta.dirname, 'node_modules/zod'),
      '@mediapipe/tasks-vision': resolve(import.meta.dirname, 'node_modules/@mediapipe/tasks-vision')
    }
  },
  /** False when the git-ignored test clips were not copied. The page then shows the drawn hands alone. */
  define: { __HAS_CLIPS__: JSON.stringify(existsSync(resolve(import.meta.dirname, 'public/media/open-notepad.mp4'))) },
  server: { port: 5312, strictPort: true, fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false }, ...(!isSsrBuild && { rollupOptions: { input: ['index.html', 'details.html', 'live.html'] } }) },
  ssr: { noExternal: [/^@astryxdesign\//] },
  test: { include: ['tests/unit/**/*.test.{ts,tsx}'] }
}))
