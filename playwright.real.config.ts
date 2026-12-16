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
// PHASE 2 waits for game-time work (investigations, a settlement day): a faster clock keeps the lane short.
const PHASE2_TIME_SCALE = process.env.WORLD_ENGINE_TIME_SCALE_PHASE2 ?? '1000';
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };
const phone = { ...devices['Pixel 7'], viewport: { width: 375, height: 812 } };

/**
 * One lane = one engine (fixed seed) + one Vite dev server + one Playwright project. Every spec file
 * gets its own lanes so two files never share a world. `spawnsEngine` lanes only get the Vite server:
 * the spec starts (and restarts) its own engine on that port, see catchup.spec.ts.
 */
interface Lane {
  name: string;
  testMatch: string;
  engine: number;
  web: number;
  device: typeof desktop;
  spawnsEngine?: boolean;
  /** Game seconds per real second for this lane's engine (default TIME_SCALE). */
  timeScale?: string;
}
const lanes: Lane[] = [
  { name: 'desktop', testMatch: 'phase0.spec.ts', engine: 18181, web: 4191, device: desktop },
  { name: 'mobile', testMatch: 'phase0.spec.ts', engine: 18182, web: 4192, device: phone },
  {
    name: 'phase1-desktop',
    testMatch: 'phase1.spec.ts',
    engine: 18183,
    web: 4193,
    device: desktop,
  },
  { name: 'phase1-mobile', testMatch: 'phase1.spec.ts', engine: 18184, web: 4194, device: phone },
  {
    name: 'phase2-desktop',
    testMatch: 'phase2.spec.ts',
    engine: 18187,
    web: 4197,
    device: desktop,
    timeScale: PHASE2_TIME_SCALE,
  },
  {
    name: 'phase2-mobile',
    testMatch: 'phase2.spec.ts',
    engine: 18188,
    web: 4198,
    device: phone,
    timeScale: PHASE2_TIME_SCALE,
  },
  {
    name: 'jobs-desktop',
    testMatch: 'jobs.spec.ts',
    engine: 18189,
    web: 4199,
    device: desktop,
    timeScale: PHASE2_TIME_SCALE,
  },
  {
    name: 'jobs-mobile',
    testMatch: 'jobs.spec.ts',
    engine: 18190,
    web: 4200,
    device: phone,
    timeScale: PHASE2_TIME_SCALE,
  },
  {
    name: 'replay-desktop',
    testMatch: 'replay.spec.ts',
    engine: 18191,
    web: 4201,
    device: desktop,
  },
];
// The restart scenario needs a database: scripts/e2e-real.sh starts a throwaway Postgres and sets this.
if (process.env.E2E_PG_URL_BASE) {
  lanes.push(
    {
      name: 'catchup-desktop',
      testMatch: 'catchup.spec.ts',
      engine: 18185,
      web: 4195,
      device: desktop,
      spawnsEngine: true,
    },
    {
      name: 'catchup-mobile',
      testMatch: 'catchup.spec.ts',
      engine: 18186,
      web: 4196,
      device: phone,
      spawnsEngine: true,
    },
  );
}

// `--project=x` should only start the servers of those lanes (engines are cheap, Vite servers are not).
const wanted = process.argv.flatMap((a, i, all) =>
  a.startsWith('--project=') ? [a.slice(10)] : a === '--project' && all[i + 1] ? [all[i + 1]] : [],
);
const active = wanted.length > 0 ? lanes.filter((l) => wanted.includes(l.name)) : lanes;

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
    testMatch: l.testMatch,
    metadata: { enginePort: l.engine },
    use: { ...l.device, baseURL: `http://127.0.0.1:${l.web}` },
  })),
  webServer: active.flatMap((l): WebServer[] => [
    ...(l.spawnsEngine
      ? []
      : [
          {
            command: bin,
            url: `http://127.0.0.1:${l.engine}/health`,
            reuseExistingServer: false,
            env: {
              WORLD_ENGINE_ADDR: `127.0.0.1:${l.engine}`,
              WORLD_ENGINE_SEED: SEED,
              WORLD_ENGINE_TIME_SCALE: l.timeScale ?? TIME_SCALE,
            },
          },
        ]),
    {
      command: `pnpm dev --host 127.0.0.1 --port ${l.web} --strictPort --bypass-lock`,
      url: `http://127.0.0.1:${l.web}`,
      reuseExistingServer: false,
      env: { API_PROXY_TARGET: `http://127.0.0.1:${l.engine}` },
    },
  ]),
});
