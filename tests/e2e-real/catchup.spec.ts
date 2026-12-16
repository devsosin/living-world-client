import { spawn, type ChildProcess } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { moveTo, openTab, serverSnapshot } from './helpers';

// Engine restart on a real database: the second start catches up the time it was down and the page shows
// the "자리를 비운 동안" summary (catch_up_completed). Needs Postgres, so scripts/e2e-real.sh starts a
// throwaway container and sets E2E_PG_URL_BASE; without it the lanes are not even created.
// The spec starts and restarts its own engine (the lane has no Playwright-managed one).
test.setTimeout(240_000);

const bin = process.env.WORLD_ENGINE_BIN!;
const SEED = process.env.WORLD_ENGINE_SEED ?? '7';
const TIME_SCALE = process.env.WORLD_ENGINE_TIME_SCALE ?? '600';
/** Real seconds the engine stays down: at the default scale far more than the 1 game hour minimum. */
const DOWN_MS = 30_000;

let engine: ChildProcess | null = null;

function startEngine(port: number, db: string): ChildProcess {
  const child = spawn(bin, [], {
    env: {
      ...process.env,
      WORLD_ENGINE_ADDR: `127.0.0.1:${port}`,
      WORLD_ENGINE_SEED: SEED,
      WORLD_ENGINE_TIME_SCALE: TIME_SCALE,
      DATABASE_URL: `${process.env.E2E_PG_URL_BASE}/${db}`,
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  return child;
}

async function waitHealthy(port: number) {
  await expect
    .poll(
      async () =>
        fetch(`http://127.0.0.1:${port}/health`).then(
          (r) => r.ok,
          () => false,
        ),
      { timeout: 60_000, intervals: [250] },
    )
    .toBe(true);
}

/** SIGTERM = graceful: the engine flushes its pending writes before it exits. */
async function stopEngine(child: ChildProcess) {
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()));
  child.kill('SIGTERM');
  await exited;
}

test.afterEach(async () => {
  if (engine && engine.exitCode === null) await stopEngine(engine);
  engine = null;
});

test('엔진 재시작 뒤 접속하면 자리를 비운 동안 요약 카드가 뜬다', async ({ page }, info) => {
  const port = (info.project.metadata as { enginePort: number }).enginePort;
  const db = `lw_${info.project.name.replace('catchup-', '')}`;
  engine = startEngine(port, db);
  await waitHealthy(port);

  await page.goto('/');
  await openTab(page, '플레이');
  await openTab(page, '지도'); // the nearby list lives under the map
  await expect(page.getByRole('region', { name: '주변' })).toBeVisible();
  // Start a long walk and go down mid-way: the restart catch-up finishes it (arrival or an encounter
  // waiting), and only such events make the summary (faction news alone is not a highlight).
  await moveTo(page, 24, 56);
  await expect
    .poll(async () => (await serverSnapshot(page)).movement !== null, { intervals: [250] })
    .toBe(true);
  const before = (await serverSnapshot(page)).clock.game_time_seconds;
  expect(
    await page.getByRole('region', { name: '자리를 비운 동안' }).count(),
    'no summary on a first start',
  ).toBe(0);

  // go down, stay down for DOWN_MS of real time, come back
  await stopEngine(engine);
  const downAt = Date.now();
  await expect
    .poll(() => Date.now() - downAt, { timeout: DOWN_MS + 5000, intervals: [500] })
    .toBeGreaterThanOrEqual(DOWN_MS);
  engine = startEngine(port, db);
  await waitHealthy(port);

  // the world caught up (the clock moved on by about the time it was down, capped at 7 days)
  const after = (await serverSnapshot(page)).clock.game_time_seconds;
  expect(after - before).toBeGreaterThan(3600);

  await page.reload();
  await openTab(page, '플레이');
  const card = page.getByRole('region', { name: '자리를 비운 동안' });
  await expect(card).toBeVisible();
  await expect(card.getByRole('heading')).toContainText('자리를 비운 동안 (게임 시간');
  await card.getByRole('button', { name: '요약 닫기' }).click();
  await expect(card).toBeHidden();
});
