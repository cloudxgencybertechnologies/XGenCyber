import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45000,
  globalTimeout: 180000,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
    viewport: { width: 1280, height: 720 },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        baseURL: 'http://localhost:3000',
      },
    },
  ],
  webServer: [
    {
      command: 'tsx e2e/support/startApi.ts',
      url: 'http://127.0.0.1:4000/api/v1/health',
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: 'tsx e2e/support/startWeb.ts',
      url: 'http://127.0.0.1:3000/robots.txt',
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: 'tsx e2e/support/startAdmin.ts',
      url: 'http://127.0.0.1:5173/',
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
