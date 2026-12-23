/**
 * Dev-only Vite config for the gallery. Run from the repo root:
 *   npx vite --config src/renderer/dev/vite.config.ts
 * then open http://localhost:5199/dev/gallery.html
 * The production build (electron.vite.config.ts) only includes overlay.html and panel.html.
 */
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: resolve('src/renderer'),
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@engine': resolve('src/engine'),
      '@realtime': resolve('src/realtime')
    }
  },
  plugins: [react()],
  define: { __CLIPS__: JSON.stringify(resolve('resources/clips').replaceAll('\\', '/')) },
  server: { port: 5199, strictPort: true, fs: { allow: [resolve('.')] } },
  build: {
    outDir: resolve('out/gallery'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        gallery: resolve('src/renderer/dev/gallery.html'),
        frame: resolve('src/renderer/dev/frame.html')
      }
    }
  }
})
