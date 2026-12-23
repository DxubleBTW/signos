import { defineConfig } from '@playwright/test'

/** Runs against the built site, served with the same headers Cloudflare will use. */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  workers: 4,
  timeout: 40_000,
  reporter: 'line',
  use: { baseURL: 'http://localhost:5311' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:5311', reuseExistingServer: false }
})
