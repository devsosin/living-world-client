import { expect, test } from '@playwright/test';
import { openTab, serverSnapshot } from '../e2e-real/helpers';
import { chooseSwordIfOffered } from './stats-helpers';

/**
 * Training ground on the server's e2e stack (CLT-321/322/325): the 허수아비 공격 button comes from
 * `special_actions[kind=training]`, start/stop work, the log carries no counts, and the job sheet lists no
 * locked ("???") entries. Phone viewport. Screenshots go to E2E_SHOT_DIR.
 */
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

test('훈련장: 허수아비 공격 시작·멈춤, 로그에 횟수 없음, 직업 탭에 잠긴 칸 없음', async ({
  page,
}) => {
  const shot = async (name: string) => {
    const dir = process.env.E2E_SHOT_DIR;
    if (dir) await page.screenshot({ path: `${dir}/training-${name}.png` });
  };
  await page.goto('/');
  await chooseSwordIfOffered(page);
  await openTab(page, '플레이');

  const snap = async () =>
    (await serverSnapshot(page)) as unknown as {
      special_actions?: { kind: string; action_id: string }[];
      character: { auto_training?: Record<string, unknown> };
    };
  const marks = async () =>
    ((await snap()).special_actions ?? [])
      .filter((a) => a.kind === 'training')
      .map((a) => a.action_id);

  const card = page.getByRole('region', { name: '장소' });
  const start = card.getByRole('button', { name: '허수아비 공격', exact: true });
  await expect(start).toBeVisible();
  expect(await marks()).toEqual(expect.arrayContaining(['start_training']));
  // the action panel does not list the training markers
  await expect(page.getByRole('region', { name: '행동' })).toHaveCount(0);
  await shot('1-before');

  await start.click();
  await expect(card.getByRole('status')).toContainText('허수아비를 치는 중');
  await expect.poll(marks).toEqual(['stop_training']);
  expect(Object.keys((await snap()).character.auto_training ?? {}).sort()).toEqual([
    'gained',
    'kind',
  ]);
  await shot('2-running');

  await card.getByRole('button', { name: '허수아비 공격 멈추기' }).click();
  await expect(card.getByRole('button', { name: '허수아비 공격', exact: true })).toBeVisible();
  await expect.poll(marks).toEqual(expect.arrayContaining(['start_training']));

  const log = page.getByRole('log').first();
  await expect(log).toContainText('자동 수련');
  expect(await log.innerText()).not.toMatch(/\d+\s*번|타격/);
  await shot('3-stopped-log');

  await openTab(page, '캐릭터');
  const job = page.getByRole('tab', { name: '직업', exact: true }).filter({ visible: true });
  if (await job.count()) await job.first().click();
  await expect(page.getByText('???')).toHaveCount(0);
  await shot('4-job');
});
