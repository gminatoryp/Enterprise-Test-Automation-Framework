import { defineConfig, devices } from '@playwright/test';
import { environment } from './utils/environment';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  outputDir: './reports/artifacts',

  // Every test creates its own data, so any two tests may run at the same time.
  fullyParallel: true,
  workers: isCI ? 2 : 4,

  // A stray test.only must fail the build, not silently skip the other tests.
  forbidOnly: isCI,

  // One retry in CI, used for diagnosis: it records a trace and labels the test
  // "flaky". failOnFlakyTests then still fails the build, so a retry never hides
  // a problem. Locally there are no retries.
  retries: isCI ? 1 : 0,
  failOnFlakyTests: isCI,

  timeout: 30_000,
  expect: { timeout: 5_000 },

  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/html', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
  ],

  use: {
    baseURL: environment.baseUrl,
    // Without this, a click on a missing button waits for the whole test timeout.
    actionTimeout: 5_000,
    screenshot: 'only-on-failure',
    // CI has retries, so record the retry. Locally there are none, so keep the failed run.
    trace: isCI ? 'on-first-retry' : 'retain-on-failure',
  },

  projects: [
    { name: 'api-tests', testMatch: ['api/**/*.spec.ts', 'negative/**/*.spec.ts'] },
    {
      name: 'chromium',
      testMatch: ['ui/**/*.spec.ts', 'regression/**/*.spec.ts'],
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  // Starts the demo app before the tests and stops it afterwards.
  webServer: environment.startsLocalApp
    ? {
        command: 'npm run app',
        url: `${environment.baseUrl}/api/health`,
        reuseExistingServer: !isCI,
        timeout: 30_000,
      }
    : undefined,
});
