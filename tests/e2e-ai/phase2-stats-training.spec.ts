import { expect, test, type Page } from '@playwright/test';
import {
  baseStatLabel,
  character as characterOf,
  chooseSwordIfOffered,
  type CharLite,
  openAbilities as openAbilitiesOf,
  shotTo,
} from './stats-helpers';

/**
 * 스탯·수련 on the server's e2e stack (design/33, #273). One serial story against one world:
 * the derived values (치명타 · 이동 속도 · 공격 속도) are listed with their makeup, the training bar fills
 * to +1 through the dummy, a level-up leaves a stat point that is allocated after the server's preview.
 * Runs before phase3.spec.ts (file order): the dummy needs the settlement the character starts in.
 * Every wait polls what the server confirmed; the client computes nothing.
 */
test.describe.configure({ mode: 'serial' });

let page: Page;
const character = () => characterOf(page);
const openAbilities = () => openAbilitiesOf(page);
const shot = (name: string) => shotTo(page, name);
const trail: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await expect(page.getByRole('region', { name: '캐릭터' }).first()).toContainText('레온');
  await chooseSwordIfOffered(page);
});
test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus)
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
});

test('능력치: 치명타·이동 속도·공격 속도가 서버 값 그대로 보이고, 누르면 구성이 펼쳐진다', async () => {
  const sheet = await openAbilities();
  const list = sheet.getByRole('list', { name: '능력치' });
  const server = (await character()).attributes ?? [];
  for (const id of ['crit_chance', 'move_speed', 'attack_speed']) {
    expect(
      server.some((a) => a.id === id),
      `server sends ${id}`,
    ).toBe(true);
  }
  for (const label of ['치명타 확률', '이동 속도', '공격 속도']) {
    const row = list.getByRole('button', { name: new RegExp(label) });
    await expect(row).toBeVisible();
    await row.click();
    await expect(row).toHaveAttribute('aria-expanded', 'true');
    // the opened line explains the number: "<label> <value> = <part> +n …"
    await expect(list.getByText(new RegExp(`${label} .* = `))).toBeVisible();
    await row.click();
  }
  await shot('attributes');
});

test('수련: 자동 수련을 켜면 막대가 차고, 가득 차면 서버가 스탯을 +1 한다', async () => {
  test.setTimeout(360_000);
  const sheet = await openAbilities();
  const training = sheet.getByRole('region', { name: '수련' });
  await expect(training).toBeVisible();
  const before = await character();
  const stat =
    (before.training ?? []).find((t) => t.cap > t.gained && t.stat === 'str') ??
    (before.training ?? []).find((t) => t.cap > t.gained);
  expect(stat, 'a stat that can still gain from training').toBeTruthy();
  const id = stat!.stat;
  const total = (c: CharLite) => c.base_stats?.find((s) => s.id === id)?.total ?? 0;
  const baseTotal = total(before);
  const gained0 = stat!.gained;
  const start = training.getByRole('button', { name: '자동 수련 시작' });
  await expect(start).toBeEnabled();
  await shot('training-start');
  // The server runs the training (start_training; no 409, no retries): wait until it confirms +1. Stamina, the daily
  // limit and the stop reasons are the server's; when it stops (stamina) the next poll starts it again.
  await start.click();
  await expect(training.getByRole('status', { name: '자동 수련 요약' })).toContainText(
    '자동 수련 중',
  );
  const row = training
    .getByRole('list', { name: '수련 진행' })
    .getByRole('listitem')
    .filter({ hasText: baseStatLabel(id) });
  const gainedNow = async () =>
    (await character()).training?.find((t) => t.stat === id)?.gained ?? 0;
  await expect
    .poll(
      async () => {
        if ((await gainedNow()) > gained0) return true;
        // the server stops the training when the stamina is out (or at a cap): start it again once it is on offer
        if (await start.isEnabled()) await start.click();
        return false;
      },
      { timeout: 330_000, intervals: [600] },
    )
    .toBe(true);
  const stop = training.getByRole('button', { name: '자동 수련 멈추기' });
  if (await stop.isVisible()) await stop.click();
  const after = await character();
  expect(total(after)).toBe(baseTotal + 1);
  // the bar and the counter in the panel show what the server confirmed
  await expect(row).toContainText('수련 +1 /');
  // the sheet shows the server's number, not a client guess
  await expect(
    sheet
      .getByRole('list', { name: '스탯' })
      .getByRole('listitem')
      .filter({ hasText: new RegExp(`${String(total(after))}`) })
      .first(),
  ).toBeVisible();
  await shot('training-plus-one');
});
