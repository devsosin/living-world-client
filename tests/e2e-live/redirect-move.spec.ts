import { expect, test } from '@playwright/test';
import { mapPointToClient, openTab, serverSnapshot } from '../e2e-real/helpers';

/**
 * Re-target while moving on the running play-test server, phone width (CLT-132): click a
 * destination, click another while the character walks, check the move re-routes from where the
 * character is (one `move_started`, no cancel) and the play log gets no movement line.
 * Screenshots go to E2E_SHOT_DIR (default test-results/live-shots).
 */
const SHOTS = process.env.E2E_SHOT_DIR ?? 'test-results/live-shots';

test('a second map click while moving re-routes from the current position, no move log lines', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  await page.goto('/');
  await openTab(page, '지도');
  // an earlier fight or walk of the shared world may still be going: wait until the server offers a move
  await expect
    .poll(
      async () => {
        const s = await serverSnapshot(page);
        return s.movement !== null || s.available_actions.includes('move_to_point');
      },
      {
        timeout: 120_000,
        intervals: [1000],
      },
    )
    .toBe(true);

  const pick = async (x: number, y: number) => {
    const p = await mapPointToClient(page, x, y);
    await page.mouse.click(p.x, p.y);
    await expect(page.getByRole('status').filter({ hasText: /km/ })).toBeVisible();
    const confirm = page.getByRole('button', { name: '여기로 이동' });
    await expect(confirm).toBeEnabled();
    return confirm;
  };
  const movement = async () => (await serverSnapshot(page)).movement as unknown as Move | null;
  type Move = { path: { points: Array<{ x: number; y: number }> }; redirected?: boolean };

  // the shared world may already be walking (e.g. resumed after a fight): then start from that
  if ((await movement()) === null) {
    await (await pick(30, 70)).click();
    await expect.poll(movement, { timeout: 20_000 }).not.toBeNull();
  }
  const first = (await movement())!;
  await page.screenshot({ path: `${SHOTS}/phone-redirect-1-moving.png` });

  // what the log says before the second click (older lines may be real server text, e.g. a resume)
  await openTab(page, '플레이');
  const logBefore = (await page.getByRole('log', { name: '이벤트 기록' }).textContent()) ?? '';
  await openTab(page, '지도');

  // let it walk a bit, then pick another place while moving (the preview must work too)
  await page.waitForTimeout(1000);
  const confirm = await pick(20, 80);
  await page.screenshot({ path: `${SHOTS}/phone-redirect-2-second-target.png` });
  await confirm.click();
  // the click lands within a couple of map units of the target (a tap is not pixel exact)
  await expect
    .poll(
      async () => {
        const end = (await movement())?.path.points.at(-1);
        return end ? Math.hypot(end.x - 20, end.y - 80) < 4 : false;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  const second = (await movement())!;
  // starts from the character's position on the first path, not from the first start or its end
  const start = second.path.points[0]!;
  expect(start).not.toEqual(first.path.points[0]);
  expect(start).not.toEqual(first.path.points.at(-1));
  await page.screenshot({ path: `${SHOTS}/phone-redirect-3-rerouted.png` });

  // no movement line was added to the play log by the re-target
  await openTab(page, '플레이');
  const log = page.getByRole('log', { name: '이벤트 기록' });
  const text = (await log.textContent()) ?? '';
  expect(text.startsWith(logBefore)).toBe(true);
  expect(text.slice(logBefore.length)).not.toMatch(/이동|출발|멈췄|향한다/);
  await page.screenshot({ path: `${SHOTS}/phone-redirect-4-log.png` });

  // leave the shared world idle
  await openTab(page, '지도');
  const cancel = page.getByRole('button', { name: '이동 취소' });
  await cancel.click();
  await page.getByRole('button', { name: '정말 취소?' }).click();
  await expect.poll(movement, { timeout: 20_000 }).toBeNull();
  await context.close();
});
