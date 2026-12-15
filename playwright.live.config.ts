import { defineConfig, devices } from '@playwright/test';

/**
 * On-demand e2e against an ALREADY RUNNING play-test server (`../play-test`, port 8702, 60x clock).
 * Not part of `scripts/verify.sh`: it needs that live server and keeps its world (no reset), so the
 * scenario reads server state instead of assuming a start state. `pnpm e2e:live` (scripts/e2e-live.sh).
 * The owner's server (port 8701) is refused on purpose.
 */
const base = process.env.E2E_LIVE_URL ?? 'http://localhost:8702';
if (/:8701(\/|$)/.test(base)) throw new Error('8701 is the owner’s world: e2e must use 8702');

export default defineConfig({
  testDir: 'tests/e2e-live',
  outputDir: 'test-results/live',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 3_000_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL: base,
    actionTimeout: 30_000,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [
    {
      name: 'live-desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
