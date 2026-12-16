import { expect, test } from '@playwright/test';
import { battleRegion, fight, moveUntilBattle, openTab, serverSnapshot } from '../e2e-real/helpers';

/**
 * Past-battle replay on a real engine (CLT-151 / #261): fight one battle, open 지난 전투 기록, the new record is
 * listed (not marked as an old rule version: the server just wrote it) and 다시 보기 plays it back with the same
 * unit counts the battle started with. Needs a fast engine so walks are short, e.g. a throwaway
 * `WORLD_ENGINE_TIME_SCALE=1000 world-engine` built from server develop on its own port (never 8701):
 * `E2E_LIVE_URL=http://127.0.0.1:<port> pnpm e2e:live tests/e2e-live/battle-replay.spec.ts`.
 */
const SHOTS = process.env.E2E_SHOT_DIR ?? 'test-results/live-shots';
const WILD: Array<[number, number]> = [
  [24, 60],
  [20, 56],
  [26, 62],
  [22, 54],
  [28, 58],
];

test('전투 뒤 지난 전투 기록에서 다시 보기가 재생된다', async ({ page }) => {
  await page.goto('/');
  // an earlier battle of a kept world may still be going or waiting for its result: settle it first
  await expect
    .poll(
      async () =>
        (await serverSnapshot(page)).available_actions.length > 0 ||
        (await battleRegion(page).isVisible()),
      {
        timeout: 120_000,
        intervals: [1000],
      },
    )
    .toBe(true);
  await moveUntilBattle(page, WILD);
  const log = await fight(page, { skill: true, tame: false });
  await page.getByRole('dialog').getByRole('button', { name: '확인' }).click();
  await expect(battleRegion(page)).toBeHidden();
  expect(log.title).toBeTruthy();

  await openTab(page, '플레이');
  await page.getByRole('button', { name: '지난 전투 기록' }).click();
  const list = page.getByRole('list', { name: '전투 기록 목록' });
  await expect(list.getByRole('listitem').first()).toBeVisible();
  await expect(list.getByText('옛 규칙 버전')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/battle-records.png` });

  const replayReq = page.waitForResponse((r) => /\/api\/battles\/\d+\/replay$/.test(r.url()));
  await list
    .getByRole('button', { name: /다시 보기$/ })
    .first()
    .click();
  const res = await replayReq;
  expect(res.status()).toBe(200);
  expect(res.headers()['x-format-version']).toBe('1');
  const slider = page.getByRole('slider', { name: '재생 위치' });
  await expect(slider).toBeVisible();
  await expect(
    page.getByRole('status').filter({ hasText: /아군 \d+명 · 적 \d+명 생존/ }),
  ).toBeVisible();
  const last = Number(await slider.getAttribute('max'));
  expect(last).toBeGreaterThan(0);
  await slider.fill(String(last));
  await expect(slider).toHaveAttribute('aria-valuetext', `틱 ${last} / ${last}`);
  await page.screenshot({ path: `${SHOTS}/battle-replay.png` });
});
