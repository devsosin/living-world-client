import { expect, test, type Page } from '@playwright/test';
import { fight, moveUntilBattle, openTab, resultDialog } from '../e2e-real/helpers';
import { character, openAbilities, shotTo, type CharLite } from './stats-helpers';

/**
 * 스탯 배분 on the server's e2e stack (design/33, #273). Runs after phase3.spec.ts (file order), which leaves the
 * character in the field. The character starts at level 4 with no points; battles bring exp until the server
 * levels it up, then one point is allocated after the server's own preview. The client computes nothing.
 */
test.describe.configure({ mode: 'serial' });

let page: Page;
const trail: string[] = [];
const shot = (name: string) => shotTo(page, name);

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.getByRole('region', { name: '캐릭터' }).first()).toContainText('레온');
});
test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus)
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
});

test('레벨업: 전투로 레벨이 오르면 스탯 포인트 알림이 뜨고 서버의 남은 포인트와 같다', async () => {
  test.setTimeout(1_200_000);
  // Each round walks a different set of points (a walk to the spot the last battle ended on is refused: already there).
  const walks = (round: number): Array<[number, number]> =>
    [0, 1, 2, 3, 4].map((i) => [18 + ((round * 5 + i * 3) % 12), 54 + ((round * 7 + i * 4) % 12)]);
  for (let round = 0; round < 40 && ((await character(page)).unspent_points ?? 0) < 1; round++) {
    await openTab(page, '플레이');
    try {
      await moveUntilBattle(page, walks(round));
    } catch (e) {
      trail.push(`round ${round}: ${String(e).slice(0, 120)}`);
      continue;
    }
    await fight(page, { skill: 'repeat' });
    await resultDialog(page)
      .getByRole('button', { name: /확인|닫기|계속/ })
      .first()
      .click();
    await expect(resultDialog(page)).toBeHidden();
  }
  const c = await character(page);
  expect(c.level, 'points come from level-ups').toBeGreaterThan(1);
  expect(c.unspent_points ?? 0).toBeGreaterThan(0);
  const notice = page.getByRole('status').filter({ hasText: /스탯 포인트 \d+개/ });
  await expect(notice.first()).toContainText(`스탯 포인트 ${c.unspent_points}개`);
  await shot('level-up');
});

test('배분: 서버 미리보기를 보고 한 점을 확정하면 스탯이 +1, 포인트가 -1 이다', async () => {
  const sheet = await openAbilities(page);
  const before = await character(page);
  const points = before.unspent_points ?? 0;
  expect(points).toBeGreaterThan(0);
  const total = (c: CharLite) => c.base_stats?.find((s) => s.id === 'str')?.total ?? 0;
  const strBefore = total(before);
  await expect(sheet.getByLabel(/^남은 스탯 포인트/)).toHaveText(String(points));
  await sheet.getByRole('button', { name: '힘 올리기' }).click();
  const panel = sheet.getByRole('group', { name: '힘 배분' });
  await expect(panel).toBeVisible();
  // nothing is sent before the second press
  expect((await character(page)).unspent_points).toBe(points);
  // the preview is the server's own (no formula in the client): it lists what changes
  const effects = panel.getByLabel('이 배분의 효과');
  await expect(effects.getByText('효과를 계산하는 중…')).toBeHidden();
  await expect(effects.locator('li').first()).toContainText('→');
  await shot('allocation-preview');
  await panel.getByRole('button', { name: '힘 +1 확정' }).click();
  await expect(panel).toBeHidden();
  await expect.poll(async () => (await character(page)).unspent_points ?? 0).toBe(points - 1);
  expect(total(await character(page))).toBe(strBefore + 1);
  await expect(sheet.getByLabel(/^남은 스탯 포인트/)).toHaveText(String(points - 1));
  // survives a reload: the same numbers come back from the server
  await page.reload();
  const again = await openAbilities(page);
  await expect(again.getByLabel(/^남은 스탯 포인트/)).toHaveText(String(points - 1));
  await shot('allocation-done');
});
