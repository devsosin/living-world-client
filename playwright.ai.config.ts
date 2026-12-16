import { defineConfig, devices } from '@playwright/test';

/**
 * PHASE 3 real-server e2e (`pnpm e2e:ai`, CLT-41): the server's e2e stack (engine + ai-worker + scheduler-worker,
 * high time scale, `scripts/e2e-server.sh` of the server repo) plus a Vite dev server whose `/api` proxy (incl. the
 * WebSocket) points at it. The stack is started by `scripts/e2e-ai.sh` (or already running: `E2E_AI_URL`). One
 * world for the whole run, so the spec is a serial story. Port 8701 (the owner's world) is refused.
 */
const target = process.env.E2E_AI_URL ?? 'http://127.0.0.1:8710';
if (/:8701(\/|$)/.test(target))
  throw new Error('8701 is the owner’s world: e2e must use the e2e stack (8710)');

const WEB_PORT = 4210;
const desktop = { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: 'tests/e2e-ai',
  outputDir: 'test-results/ai',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  },
  projects: [{ name: 'ai-desktop', use: desktop, metadata: { target } }],
  webServer: {
    command: `pnpm dev --host 127.0.0.1 --port ${WEB_PORT} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${WEB_PORT}`,
    reuseExistingServer: false,
    env: { API_PROXY_TARGET: target },
  },
});
