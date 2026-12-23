import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'electron-vite'

const alias = {
  '@shared': resolve('src/shared'),
  '@engine': resolve('src/engine'),
  '@realtime': resolve('src/realtime')
}

export default defineConfig({
  main: {
    resolve: { alias },
    define: { __SERVER_URL__: JSON.stringify(process.env.SIGNOS_SERVER_URL ?? 'http://127.0.0.1:8787') },
    build: { rollupOptions: { input: resolve('src/main/index.ts') } }
  },
  preload: {
    resolve: { alias },
    // Sandboxed preload scripts must be one CommonJS file.
    build: { rollupOptions: { input: resolve('src/preload/index.ts'), output: { format: 'cjs', entryFileNames: 'index.cjs' } } }
  },
  renderer: {
    root: resolve('src/renderer'),
    resolve: { alias },
    plugins: [react()],
    build: {
      // Fonts stay files: the pages' security policy does not load anything from inside a style sheet.
      assetsInlineLimit: 0,
      rollupOptions: {
        input: { overlay: resolve('src/renderer/overlay.html'), panel: resolve('src/renderer/panel.html') }
      }
    }
  }
})
