import { defineConfig, devices } from '@playwright/test';

const API_PORT = 4100;
const WEB_PORT = 3100;
const webUrl = `http://localhost:${WEB_PORT}`;
const apiUrl = `http://localhost:${API_PORT}`;

/** Runs the production builds of web, API and worker against throwaway databases. */
export default defineConfig({
  testDir: './e2e',
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: { baseURL: webUrl, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command:
        'mkdir -p .local && node ../../packages/db/dist/cli/migrate.js && node ../../packages/db/dist/cli/seed.js && (node ../worker/dist/main.js > .local/worker-e2e.log 2>&1 &) && node ../api/dist/main.js 2>&1 | tee .local/api-e2e.log',
      url: `${apiUrl}/health/ready`,
      env: {
        NODE_ENV: 'test',
        API_PORT: String(API_PORT),
        API_PUBLIC_URL: apiUrl,
        WEB_ORIGINS: webUrl,
        AUTH_SECRET: 'a-secret-used-only-by-the-automated-tests',
        AI_PROVIDER: 'simulated',
      },
    },
    {
      // NEXT_PUBLIC_ values are fixed at build time, so the test needs a build of its own.
      command: `next build && next start --port ${WEB_PORT}`,
      url: webUrl,
      timeout: 180_000,
      env: { NEXT_PUBLIC_API_URL: apiUrl, NEXT_PUBLIC_SITE_URL: webUrl },
    },
  ],
});
