/*
 * Website tests with Playwright (RAD-47): npm run test:e2e
 * They run against minimafm-api's full Docker environment (website, API and test data):
 *   cd ../minimafm-api && docker compose up -d --build
 * Another address: WEB_URL=https://... npm run test:e2e
 * Browser: WebKit (Safari's). The first time: npx playwright install webkit
 */
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: process.env.WEB_URL ?? 'http://localhost:8080',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }],
});
