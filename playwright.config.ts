import { defineConfig, devices } from '@playwright/test';

/** Runs the real production build, because the offline worker is off in development. */
export default defineConfig({
  testDir: 'e2e',
  use: { ...devices['Pixel 5'], baseURL: 'http://localhost:9003' },
  webServer: { command: 'npm run build && npx next start -p 9003', url: 'http://localhost:9003', timeout: 240_000, reuseExistingServer: true },
});
