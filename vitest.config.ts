import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve('src/shared'),
      '@engine': resolve('src/engine'),
      '@realtime': resolve('src/realtime')
    }
  },
  test: { include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.ts', 'server/src/**/*.test.ts'] }
})
