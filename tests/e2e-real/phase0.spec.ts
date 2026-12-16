import { expect, test } from '@playwright/test';
import {
  battleRegion,
  fight,
  moveTo,
  moveUntilBattle,
  openTab,
  resultDialog,
  serverGameSeconds,
  serverSnapshot,
} from './helpers';

const WALKS: Array<[number, number]> = [
  [24, 60],
  [20, 64],
  [26, 58],
  [22, 66],
  [28, 62],
];

const trail: string[] = [];
// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) {
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
    console.log(`[${info.project.name}] trail:\n${trail.join('\n')}`);
  }
});

// One serial story against a freshly started, fixed-seed world-engine (see playwright.real.config.ts).
test('PHASE 0: solo → move → encounter → battle → tame → army → battle with the army unit', async ({
  page,
}, info) => {
  const shot = (name: string) =>
    page.screenshot({ path: `test-results/real/${info.project.name}-${name}.png` });
  const moveResponses: number[] = [];
  page.on('response', async (r) => {
    if (r.request().method() === 'POST' && r.url().endsWith('/worlds/dev/actions')) {
      const body = r.request().postDataJSON() as { action_id?: string };
      if (body.action_id === 'move_to_point') moveResponses.push(r.status());
    }
  });

  // diagnostics for a failed run: console errors and every non-frame server message, in order
  trail.length = 0;
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  page.on('websocket', (ws) =>
    ws.on('framereceived', (f) => {
      const text = String(f.payload);
      if (!text.includes('"kind":"battle_frame"')) trail.push(`ws: ${text.slice(0, 160)}`);
    }),
  );

  // 1. load: a solo start from the server snapshot
  await page.goto('/');
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('레온');
  await openTab(page, '부대');
  await expect(page.getByRole('region', { name: '부대' })).toContainText(
    `지휘 슬롯 0/${(await serverSnapshot(page)).army.slots_cap}`,
  );
  await shot('1-loaded');

  // 2. move via the map (preview → confirm); a double click must reach the server once
  await moveTo(page, 20, 62, { doubleClick: true });
  await expect(page.getByTestId('player-marker')).toHaveAttribute('data-moving', 'true');
  await shot('2-moving');

  // 3-5. encounter → battle view → fireball, tap-to-move, tame (a failed tame or an enemy killed
  // by the auto attack just means another encounter; the seed fixes the first one, not the timing)
  let tamedIn = 0;
  for (let attempt = 1; attempt <= 5 && tamedIn === 0; attempt++) {
    if (attempt > 1) await moveUntilBattle(page, WALKS);
    await expect(battleRegion(page)).toBeVisible();
    if (attempt === 1) {
      expect(moveResponses.filter((s) => s === 200)).toHaveLength(1);
      await shot('3-battle');
    }
    const clockAtStart = await serverGameSeconds(page);
    await page.waitForTimeout(1500); // 1.5 s real = 900 game s if the clock ran
    expect(await serverGameSeconds(page)).toBe(clockAtStart); // frozen while the battle runs
    if (attempt === 1) {
      // a reload in the middle of the battle resumes the same battle from the server
      await page.reload();
      await expect(battleRegion(page)).toBeVisible();
    }
    const log = await fight(page, { skill: true, manualMove: true, tame: true });
    console.log(`[${info.project.name}] battle ${attempt}`, JSON.stringify(log));
    expect(log.usedSkill).toBe(true);
    expect(log.moved).toBe(true);
    expect(log.title).toBe('승리');
    // a 10-30 s battle did not advance game time (it would be 6000-18000 s at this scale)
    expect((await serverGameSeconds(page)) - clockAtStart).toBeLessThan(600);
    await shot(`4-result-${attempt}`);
    if (log.tamed) tamedIn = attempt;
    await resultDialog(page).getByRole('button', { name: '확인' }).click();
    await expect(battleRegion(page)).toBeHidden();
  }
  expect(tamedIn).toBeGreaterThan(0);

  // the tamed unit joined the army (the squad had room)
  await openTab(page, '부대');
  const armyPanel = page.getByRole('region', { name: '부대' });
  await expect(armyPanel).toContainText('포획 몬스터');
  await expect(armyPanel).toContainText(
    `지휘 슬롯 1/${(await serverSnapshot(page)).army.slots_cap}`,
  );
  await shot('5-army');

  // 6. a reload restores the same server-confirmed state
  await page.reload();
  await openTab(page, '부대');
  await expect(page.getByRole('region', { name: '부대' })).toContainText(
    `지휘 슬롯 1/${(await serverSnapshot(page)).army.slots_cap}`,
  );
  await expect(page.getByRole('region', { name: '부대' })).toContainText('포획 몬스터');

  // 7. move again: the army unit fights next to the player and the battle ends without input
  await moveUntilBattle(page, WALKS);
  await expect(battleRegion(page)).toBeVisible();
  // the player plus the tamed unit fight on the allied side
  await expect(page.getByLabel('유닛 상태').getByText(/^아군/)).toHaveCount(2);
  await shot('7-battle-with-army');
  const second = await fight(page, {});
  console.log(`[${info.project.name}] battle 2`, JSON.stringify(second));
  await shot('7-result');
  await resultDialog(page).getByRole('button', { name: '확인' }).click();
  await expect(battleRegion(page)).toBeHidden();

  // 8. one more battle: run to the edge for a flee
  await moveUntilBattle(page, WALKS);
  await expect(battleRegion(page)).toBeVisible();
  const third = await fight(page, { flee: true });
  console.log(`[${info.project.name}] battle 3`, JSON.stringify(third));
  expect(third.title).toBe('도주 성공');
  await shot('8-fled');
  await resultDialog(page).getByRole('button', { name: '확인' }).click();
  await expect(battleRegion(page)).toBeHidden();
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('레온');
});
