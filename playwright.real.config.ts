import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

/**
 * Real-server e2e (`pnpm e2e:real`). Each project gets its OWN world-engine (fixed seed, restarted per
 * run, so the in-memory world always starts from the same state) and its own Vite dev server whose
 * `/api` proxy (incl. WebSocket) points at that engine. Dev-only: nothing here ships.
 * `scripts/e2e-real.sh` builds the engine and exports WORLD_ENGINE_BIN.
 */
type WebServer = Extract<NonNullable<PlaywrightTestConfig['webServer']>, unknown[]>[number];

const bin = process.env.WORLD_ENGINE_BIN;
if (!bin) throw new Error('WORLD_ENGINE_BIN is unset; run via scripts/e2e-real.sh (pnpm e2e:real)');

const SEED = process.env.WORLD_ENGINE_SEED ?? '7';
const TIME_SCALE = process.env.WORLD_ENGINE_TIME_SCALE ?? '600';
const lanes = [
  {
    name: 'desktop',
    engine: 18181,
    web: 4191,
    device: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
  },
  {
    name: 'mobile',
    engine: 18182,
    web: 4192,
    device: { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } },
  },
];

export default defineConfig({
  testDir: 'tests/e2e-real',
  outputDir: 'test-results/real',
  fullyParallel: false,
  workers: 2,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  use: {
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Use a preinstalled Chromium when the bundled revision is missing (see README "Real-server e2e").
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: lanes.map((l) => ({
    name: l.name,
    use: { ...l.device, baseURL: `http://127.0.0.1:${l.web}` },
  })),
  webServer: lanes.flatMap((l): WebServer[] => [
    {
      command: bin,
      url: `http://127.0.0.1:${l.engine}/health`,
      reuseExistingServer: false,
      env: {
        WORLD_ENGINE_ADDR: `127.0.0.1:${l.engine}`,
        WORLD_ENGINE_SEED: SEED,
        WORLD_ENGINE_TIME_SCALE: TIME_SCALE,
      },
    },
    {
      command: `pnpm dev --host 127.0.0.1 --port ${l.web} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${l.web}`,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${l.engine}` },
    },
  ]),
});
