import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import {
  battleRegion,
  fight,
  moveTo,
  moveUntilBattle,
  openTab,
  resultDialog,
  serverSnapshot,
  waitWalkEnd,
} from './helpers';

// PHASE 2 job paths on the real engine (docs/design/21 "직업 획득 경로", D-113, server SRV-173..175): the
// trainer NPC's dialogue, the event job (gate captain's patrol → sentinel) and the "전직이 가능합니다" notice.
// One serial story per viewport against its own freshly started world-engine (fixed seed, fast clock);
// every wait polls server state. Nothing here mutates state except through the UI's own server actions.
test.describe.configure({ mode: 'serial' });

interface Snap {
  character: { job: string; class_options?: Array<{ job: string }> };
  class_offers?: Array<{
    offer_id: string;
    class_id: string;
    source: string;
    from_npc_id?: string;
  }>;
  npcs_here?: Array<{ npc_id: string; name: string; can_talk: boolean }>;
  available_actions: string[];
  dialogue?: { dialogue_id: string } | null;
  movement: unknown;
}
let page: Page;
const trail: string[] = [];
const snap = async () => (await serverSnapshot(page)) as unknown as Snap;

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  await page.goto('/');
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('레온');
});
test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) {
    const port = info.project.metadata.enginePort as number;
    const recent = await fetch(`http://127.0.0.1:${port}/worlds/dev/events?limit=40`)
      .then(
        (r) => r.json() as Promise<{ events: Array<{ seq: number; kind: string; text: string }> }>,
      )
      .then((b) => b.events.sort((x, y) => x.seq - y.seq))
      .then((es) => es.map((e) => `${e.seq} ${e.kind} ${e.text.replace(/\n/g, ' ')}`))
      .catch(() => ['(events unavailable)']);
    const body = [...trail, '--- last server events ---', ...recent].join('\n');
    await info.attach('trail', { body, contentType: 'text/plain' });
    writeFileSync(`test-results/real/${info.project.name}-trail.txt`, body);
  }
});

/** Key screenshots go to $E2E_SHOT_DIR when it is set (not part of the assertions). */
const shot = async (name: string) => {
  const dir = process.env.E2E_SHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/jobs-${test.info().project.name}-${name}.png` });
};

const dialog = () => page.getByRole('dialog', { name: /./ });
const answer = (name: string | RegExp) =>
  dialog().getByRole('list', { name: '대답' }).getByRole('button', { name });

/** Opens the talk from the place card (the server only offers `talk_npc` where the NPC stands). */
async function talkTo(npcName: string) {
  await openTab(page, '플레이');
  // A click that races a state change is answered 409 (stale state version): the UI stays as it was, click again.
  await expect(async () => {
    if (await dialog().isVisible()) return;
    await page
      .getByRole('button', { name: new RegExp(`^대화.*${npcName}`) })
      .click({ timeout: 3000 });
    await expect(dialog()).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 30_000 });
}

async function closeTalk() {
  const end = dialog().getByRole('button', { name: /^(대화 끝내기|닫기)$/ });
  await end.click();
  await expect(dialog()).toBeHidden();
  await expect.poll(async () => (await snap()).dialogue ?? null).toBeNull();
}

test('시작 무기를 고른다(검)', async () => {
  await openTab(page, '캐릭터');
  const choice = page.getByRole('region', { name: '시작 무기 선택' });
  await expect(choice).toBeVisible();
  await choice.getByRole('listitem').filter({ hasText: /검/ }).first().getByRole('button').click();
  await choice.getByRole('button', { name: /\(으\)로 시작$/ }).click();
  await expect(choice).toBeHidden();
});

test('교관 대화: 요건 전에는 직업 선택지가 없고, 대화는 닫으면 서버에서도 닫힌다', async () => {
  const start = await snap();
  expect(start.npcs_here?.map((n) => n.npc_id)).toContain('class_instructor');
  expect(start.class_offers ?? []).toEqual([]);
  await talkTo('교관 하이델');
  await expect(dialog()).toContainText('모험가인가');
  await shot('1-trainer-dialogue');
  expect((await snap()).dialogue?.dialogue_id).toBeTruthy();
  await answer('직업은 어떻게 얻나?').click();
  await expect(dialog()).toContainText('손에 익은 무기');
  await answer('다른 이야기를 듣는다.').click();
  await answer('내가 택할 수 있는 직업이 있나?').click();
  // Nothing qualifies yet: only the way back (the server builds the choices, never the client).
  await expect(dialog()).toContainText('걸을 수 있는 길');
  await expect(answer(/의 길을 걷겠다|나아가겠다/)).toHaveCount(0);
  // A reload keeps the talk open on the server, and the client brings the panel back from the snapshot (#247).
  await page.reload();
  await expect(dialog()).toContainText('걸을 수 있는 길');
  await shot('1b-trainer-dialogue-after-reload');
  await closeTalk();
});

const WALKS: Array<[number, number]> = [
  [24, 60],
  [20, 64],
  [26, 58],
  [22, 56],
];
const GATE: [number, number] = [30, 70];
const MAX_BATTLES = 16;

test('전투로 검 숙련을 올리면 교관의 전사 제안이 알림으로 온다', async () => {
  test.setTimeout(900_000);
  let battles = 0;
  while (((await snap()).class_offers ?? []).length === 0) {
    expect(battles, `전투 ${MAX_BATTLES}번에도 제안이 없다`).toBeLessThan(MAX_BATTLES);
    await moveUntilBattle(page, WALKS);
    const log = await fight(page, { skill: 'repeat' });
    expect(log.title).toBe('승리');
    await resultDialog(page).getByRole('button', { name: '확인' }).click();
    await expect(battleRegion(page)).toBeHidden();
    battles += 1;
  }
  console.log(`jobs: warrior offer after ${battles} battles`);
  const offers = (await snap()).class_offers!;
  expect(offers.map((o) => [o.class_id, o.source, o.from_npc_id])).toEqual([
    ['warrior', 'npc', 'class_instructor'],
  ]);
  await openTab(page, '플레이');
  await expect(page.getByRole('log', { name: '이벤트 기록' })).toContainText(
    '교관 하이델에게 이야기를 들어 보자',
  );
  await expect(page.getByRole('status').filter({ hasText: '직업 제안 1건' }).first()).toContainText(
    '전사',
  );
});

/**
 * Walks back to the gate (NPCs only talk where they stand). The server resumes the last walk after a
 * battle and a walk can meet wolves again: fight whatever comes and re-issue the move until it arrives.
 */
async function returnToGate() {
  for (let round = 0; round < 12; round++) {
    if ((await waitWalkEnd(page)) === 'battle') {
      await fight(page, { skill: 'repeat' });
      await resultDialog(page).getByRole('button', { name: '확인' }).click();
      await expect(battleRegion(page)).toBeHidden();
      continue;
    }
    if (((await snap()).npcs_here ?? []).length > 0) return;
    await moveTo(page, GATE[0], GATE[1]);
  }
  throw new Error('성문에 돌아오지 못했다');
}

test('성문으로 돌아가 교관과 대화해 전사를 고른다', async () => {
  test.setTimeout(600_000);
  await returnToGate();
  await talkTo('교관 하이델');
  await answer('내가 택할 수 있는 직업이 있나?').click();
  await expect(answer('전사의 길을 걷겠다.')).toBeVisible();
  await expect(answer('마법사의 길을 걷겠다.')).toHaveCount(0); // not offered: the server builds the list
  await answer('전사의 길을 걷겠다.').click();
  await expect(dialog()).toContainText('선택에는 책임이 따른다');
  await closeTalk();
  await expect.poll(async () => (await snap()).character.job).toBe('warrior');
  await expect.poll(async () => (await snap()).class_offers ?? []).toEqual([]);
  await expect(page.getByRole('button', { name: '직업 시트 보기' })).toHaveCount(0);
});

test('이벤트 직업: 경비 대장의 순찰을 맡으면 "전직이 가능합니다" 알림과 파수꾼 제안이 온다', async () => {
  await talkTo('경비 대장 브란');
  await answer('성문 순찰을 도울 일이 있나?').click();
  await expect(dialog()).toContainText('순찰');
  await answer('맡겠다.').click();
  await expect(dialog()).toContainText('수고했다');
  await closeTalk();
  await expect
    .poll(async () =>
      (await snap()).class_offers?.map((o) => [o.class_id, o.source, o.from_npc_id]),
    )
    .toEqual([['sentinel', 'event', 'gate_captain']]);
  await openTab(page, '플레이');
  const log = page.getByRole('log', { name: '이벤트 기록' });
  await expect(log).toContainText('경비 대장 브란의 일을 마쳤다.');
  await expect(log).toContainText('파수꾼으로 전직이 가능합니다');
  await expect(page.getByRole('status').filter({ hasText: '직업 제안 1건' }).first()).toContainText(
    '파수꾼',
  );
  await shot('2-notice');
});

test('알림에서 직업 시트로 가 파수꾼으로 전직한다(확인 단계 포함)', async () => {
  await page
    .getByRole('button', { name: '직업 시트 보기' })
    .filter({ visible: true })
    .first()
    .click();
  const sheet = page.getByRole('region', { name: '직업' });
  await expect(sheet).toBeVisible();
  await shot('3-class-sheet');
  await sheet
    .getByRole('list', { name: '선택할 수 있는 직업' })
    .getByRole('button', { name: /파수꾼/ })
    .click();
  await sheet
    .getByRole('group', { name: '파수꾼 확인' })
    .getByRole('button', { name: /확정$/ })
    .click();
  await expect.poll(async () => (await snap()).character.job).toBe('sentinel');
  await shot('4-sentinel');
  // The server withdraws the offer once the class is taken; the notice goes with it.
  await expect.poll(async () => (await snap()).class_offers ?? []).toEqual([]);
  await expect(page.getByRole('button', { name: '직업 시트 보기' })).toHaveCount(0);
});

test('새로고침해도 직업과 제안 없음이 서버 상태 그대로다', async () => {
  await page.reload();
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('파수꾼');
  expect((await snap()).class_offers ?? []).toEqual([]);
});
