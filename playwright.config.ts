import { defineConfig, devices } from '@playwright/test';

/**
 * Runs against the production build (`npm run build` first) and a real Postgres.
 * Two copies of the app share one database, as separate instances do in production, so the live editing tests
 * prove that people on different servers see each other's changes.
 *
 * With E2E_URL set, the same tests run against that deployed copy instead.
 * With E2E_BROWSER=webkit (Safari's engine) or E2E_BROWSER=firefox, they run in that browser instead of Chrome's.
 */
const DEPLOYED = process.env.E2E_URL;
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://draftroom@127.0.0.1:5433/draftroom_e2e';
const DEVICES = {
  chromium: { desktop: 'Desktop Chrome', phone: 'Pixel 7' },
  webkit: { desktop: 'Desktop Safari', phone: 'iPhone 15' },
  // Playwright can't imitate a phone in Firefox.
  firefox: { desktop: 'Desktop Firefox', phone: null },
};
const { desktop, phone } = DEVICES[(process.env.E2E_BROWSER ?? 'chromium') as keyof typeof DEVICES];

export const SERVERS: readonly [string, string] = DEPLOYED ? [DEPLOYED, DEPLOYED] : ['http://localhost:3100', 'http://localhost:3200'];

export const settingsFor = (url: string) => ({
  DATABASE_URL, DATABASE_URL_UNPOOLED: DATABASE_URL, BETTER_AUTH_URL: url, BETTER_AUTH_SECRET: 'only-used-by-the-browser-tests-0123456789',
});

const server = (url: string) => ({
  command: `npx next start -p ${new URL(url).port}`,
  url: `${url}/sign-in`,
  reuseExistingServer: false,
  env: settingsFor(url),
});

export default defineConfig({
  testDir: 'e2e',
  globalSetup: DEPLOYED ? undefined : './e2e/prepare-database.ts',
  fullyParallel: true,
  // A deployed copy counts sign-ins per address, and all workers share one.
  workers: DEPLOYED ? 2 : 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: DEPLOYED ? 90_000 : 45_000,
  expect: { timeout: DEPLOYED ? 20_000 : 10_000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: SERVERS[0], trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices[desktop], viewport: { width: 1440, height: 900 } }, testIgnore: /phone/ },
    ...(phone ? [{ name: 'phone', use: devices[phone], testMatch: /phone/ }] : []),
  ],
  webServer: DEPLOYED ? undefined : SERVERS.map(server),
});
