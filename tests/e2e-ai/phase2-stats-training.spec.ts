import { expect, test, type Page } from '@playwright/test';
import {
  character as characterOf,
  chooseSwordIfOffered,
  openAbilities as openAbilitiesOf,
  shotTo,
} from './stats-helpers';

/**
 * 스탯 on the server's e2e stack (design/33, #273). One serial story against one world:
 * the derived values (치명타 · 이동 속도 · 공격 속도) are listed with their makeup (training: training-ground.spec.ts).
 * Runs before phase3.spec.ts (file order).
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
