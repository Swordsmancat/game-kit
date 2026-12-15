import { defineConfig } from '@playwright/test';

const PORT = 5193;
// Uses Windows system Edge by default (no browser download required).
// Set E2E_CHANNEL=bundled to use Playwright's bundled Chromium instead.
const channel = process.env.E2E_CHANNEL ?? 'msedge';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 720 },
    ...(channel === 'bundled' ? {} : { channel }),
  },
  webServer: {
    command: `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
