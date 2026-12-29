import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the production build (`npm run build` first) and a real Postgres.
 * Two copies of the app share one database, as separate instances do in production, so the live editing tests
 * prove that people on different servers see each other's changes.
 */
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://draftroom@127.0.0.1:5433/draftroom_e2e';
export const SERVERS = ['http://localhost:3100', 'http://localhost:3200'] as const;

const server = (url: string) => ({
  command: `npx next start -p ${new URL(url).port}`,
  url: `${url}/sign-in`,
  reuseExistingServer: false,
  env: { DATABASE_URL, DATABASE_URL_UNPOOLED: DATABASE_URL, BETTER_AUTH_URL: url, BETTER_AUTH_SECRET: 'only-used-by-the-browser-tests-0123456789' },
});

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/prepare-database.ts',
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: SERVERS[0], trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /phone/ },
    { name: 'phone', use: devices['Pixel 7'], testMatch: /phone/ },
  ],
  webServer: SERVERS.map(server),
});
