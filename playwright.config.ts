import { defineConfig, devices } from '@playwright/test';

// The evaluator starts the UI and API itself, so there is deliberately no `webServer` block.
// Run `npm start` here and the API (see its README) before `npm test`.
export default defineConfig({
  testDir: './tests',
  // Tests share one warehouse database, so they run one at a time and clean up after themselves.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: [
    ['list'],
    ['json', { outputFile: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE || 'test-results/results.json' }],
  ],
  use: {
    baseURL: process.env.UI_BASE_URL || process.env.BASE_URL || 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
