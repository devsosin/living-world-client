import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { battleRegion, fight, openTab, resultDialog, serverSnapshot, waitWalkEnd } from './helpers';

// PHASE 2 core loop on the real engine (fixed seed, scaled clock, docs/design/19, 22, 23, 29): the
// character stands still, the server's automatic discovery raises hints and exposes a trail, the trail
// is investigated three times, the hidden dungeon is entered and cleared, the loot is sold, gear is
// worn, a day passes (upkeep settlement) and a reload restores everything. One serial story per
// viewport against its own freshly started world-engine; waits poll server state, no sleeps.
test.describe.configure({ mode: 'serial' });

const TRAIL: Array<[number, number]> = [
  [28, 62],
  [22, 58],
  [19, 54],
];
const ENTRANCE: [number, number] = [18, 52];
const GATE: [number, number] = [30, 70];

interface Snap {
  state_version: number;
  character: {
    gold: number;
    hp: number;
    mp: number;
    stats: { max_hp: number; max_mp: number };
    level: number;
    position: { type: string; point?: { x: number; y: number }; location?: string };
    equipment: Record<string, string | null>;
    inventory: { stacks: Array<{ item: string; count: number }> };
    starting_weapon_chosen: boolean;
  };
  army: { units: Array<{ id: number; name: string; battle_ready?: boolean; kind?: string }> };
  special_actions?: Array<{
    id: string;
    kind: string;
    action_id: string;
    target_id?: string;
    label: string;
  }>;
  dungeon?: { dungeon_id: string; current_room: string; next_choices: unknown[] } | null;
  dungeon_entrances?: Array<{ dungeon_id: string }>;
  places?: { discovered_places: Array<{ id: string }> };
  movement: unknown;
  encounter: unknown;
  paused_move?: unknown;
  shop?: { shop_id: string } | null;
  available_actions: string[];
}
interface Ev {
  seq: number;
  kind: string;
  text: string;
  payload: Record<string, unknown>;
}

let page: Page;
const trail: string[] = [];

const snap = async () => (await serverSnapshot(page)) as unknown as Snap;
async function events(): Promise<Ev[]> {
  const res = await page.request.get('/api/worlds/dev/events?limit=500');
  // the endpoint lists newest first; oldest first reads like the story
  return ((await res.json()) as { events: Ev[] }).events.sort((a, b) => a.seq - b.seq);
}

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
      .then((r) => r.json() as Promise<{ events: Ev[] }>)
      .then((b) => b.events.sort((x, y) => x.seq - y.seq))
      .then((es) => es.map((e) => `${e.seq} ${e.kind} ${e.text.replace(/\n/g, ' ')}`))
      .catch(() => ['(events unavailable)']);
    const body = [...trail, '--- last server events ---', ...recent].join('\n');
    await info.attach('trail', { body, contentType: 'text/plain' });
    writeFileSync(`test-results/real/${info.project.name}-trail.txt`, body);
    await page.screenshot({ path: `test-results/real/${info.project.name}-${info.line}.png` });
  }
});

/** Plays a battle that is on screen to its end with the auto attack. */
async function settleBattle(plan: Parameters<typeof fight>[1] = {}) {
  if (await battleRegion(page).isVisible()) {
    await fight(page, plan);
    await resultDialog(page).getByRole('button', { name: '확인' }).click();
    await expect(battleRegion(page)).toBeHidden();
  }
}

const NODES: Record<string, [number, number]> = { gate: [30, 70] };
const near = (s: Snap, [x, y]: [number, number]) => {
  const p =
    s.character.position.point ??
    (s.character.position.location ? NODES[s.character.position.location] : undefined);
  const q = Array.isArray(p) ? { x: p[0], y: p[1] } : p;
  return q !== undefined && Math.hypot(q.x - x, q.y - y) < 0.3;
};

/**
 * Starts a walk to a map point with the same `move_to_point` request the map sends. The map UI itself
 * is covered by phase1; here it cannot be used because the trail points lie within a marker's tap
 * radius of a place (a tap there selects the place, not the point).
 */
async function startWalk([x, y]: [number, number]) {
  const version = ((await snap()) as unknown as { state_version: number }).state_version;
  const res = await page.request.post('/api/worlds/dev/actions', {
    data: {
      action_id: 'move_to_point',
      target: { x, y },
      continue_after_battle: true,
      expected_state_version: version,
      idempotency_key: `e2e-${x}-${y}-${version}`,
    },
  });
  const body = await res.text();
  // the investigation (game 20 min) is still on: the server lists move_to_point but refuses it
  if (!res.ok() && body.includes('살피는 중')) {
    await page.waitForTimeout(500);
    return;
  }
  expect(res.ok(), body).toBe(true);
}

/** Walks to a map point; encounters on the way are fought out, a stopped move is resumed. */
async function walkTo(target: [number, number]) {
  for (let i = 0; i < 12; i++) {
    await settleBattle();
    const s = await snap();
    if (near(s, target) && s.movement === null) return;
    if (s.paused_move) {
      await openTab(page, '플레이');
      await page
        .getByRole('region', { name: '멈춘 이동' })
        .getByRole('button', { name: '계속 이동' })
        .click();
    } else if (s.movement === null && s.encounter === null) {
      await startWalk(target);
    }
    await waitWalkEnd(page);
  }
  throw new Error(`could not reach ${target}`);
}

/**
 * Drinks health potions until HP is back above 90%, and a mana potion when MP is below 50% (the
 * fireball needs it). A fight at low HP is fled by the auto battle at once, and a boss room retries
 * immediately with no chance to drink, so the party enters every room topped up. Sent as the same `use_item` request
 * the bag sends.
 */
async function topUp() {
  for (let i = 0; i < 8; i++) {
    const s = await snap();
    const c = s.character;
    const version = (s as unknown as { state_version: number }).state_version;
    const has = (item: string) => c.inventory.stacks.find((x) => x.item === item)?.count ?? 0;
    const item =
      c.hp < c.stats.max_hp * 0.9 && has('health_potion') > 0
        ? 'health_potion'
        : c.mp < c.stats.max_mp * 0.5 && has('mana_potion') > 0
          ? 'mana_potion'
          : null;
    if (item === null || !s.available_actions.includes('use_item')) return;
    const res = await page.request.post('/api/worlds/dev/actions', {
      data: {
        action_id: 'use_item',
        target_id: item,
        expected_state_version: version,
        idempotency_key: `e2e-${item}-${version}`,
      },
    });
    expect(res.ok(), await res.text()).toBe(true);
    await expect.poll(async () => (await snap()).state_version).toBeGreaterThan(version);
  }
}

/** Opens the special-action rail and returns its panel. */
async function openRail() {
  await openTab(page, '플레이');
  const rail = page.getByRole('region', { name: '행동' });
  await expect(rail).toBeVisible();
  if ((await rail.getByRole('list').count()) === 0) await rail.getByRole('button').click();
  return rail;
}

/**
 * Investigates a trace point through the action rail. The offer lasts game 2 hours (seconds of real
 * time on the fast clock): when it lapses before the click lands, wait for it to be offered again.
 */
async function investigate(id: string, ordinal: number, point: [number, number]) {
  const progressed = async () =>
    (await events()).filter((e) => e.kind === 'trail_progressed').length;
  for (let attempt = 0; attempt < 6; attempt++) {
    const offered = await expect
      .poll(async () => (await snap()).special_actions?.map((a) => a.target_id) ?? [], {
        timeout: 20_000,
        intervals: [200],
      })
      .toContain(id)
      .then(
        () => true,
        () => false,
      );
    if (!offered) {
      // the offer lapsed before it was looked at (a loaded machine): the trace is offered again when the
      // character comes back to it
      await walkTo([point[0] + 1.5, point[1]]);
      await walkTo(point);
      continue;
    }
    try {
      const rail = await openRail();
      await rail.getByRole('listitem').first().getByRole('button').click({ timeout: 3000 });
    } catch {
      continue; // the offer lapsed under the cursor
    }
    try {
      await expect.poll(progressed, { timeout: 8000, intervals: [200] }).toBe(ordinal);
      return;
    } catch {
      // not accepted: offer again
    }
  }
  throw new Error(`could not investigate ${id}`);
}

test('시작 무기를 고른다', async () => {
  await openTab(page, '캐릭터');
  const choice = page.getByRole('region', { name: '시작 무기 선택' });
  await expect(choice).toBeVisible();
  await choice.getByRole('listitem').first().getByRole('button').click();
  await choice.getByRole('button', { name: /\(으\)로 시작$/ }).click();
  await expect.poll(async () => (await snap()).character.starting_weapon_chosen).toBe(true);
  await expect(choice).toBeHidden();
});

test('주점: 성문에서 용병을 고용하면 부대 탭에 전투 가능 상태로 나온다', async () => {
  await openTab(page, '플레이');
  await page.getByRole('region', { name: '장소' }).getByRole('button', { name: '주점' }).click();
  const dialog = page.getByRole('dialog', { name: '주점' });
  await expect(dialog).toBeVisible();
  const gold = (await snap()).character.gold;
  await dialog.getByRole('button', { name: /^고용 방패병/ }).click();
  await expect.poll(async () => (await snap()).army.units.length).toBe(1);
  const unit = (await snap()).army.units[0]!;
  expect(unit.battle_ready).toBe(true);
  expect((await snap()).character.gold).toBeLessThan(gold);
  await dialog.getByRole('button', { name: '닫기' }).click();
  await openTab(page, '부대');
  const army = page.getByRole('region', { name: '부대' });
  await expect(army).toContainText(unit.name);
  await expect(army).not.toContainText('준비 안 됨');
});

test('상점: 출발 전에 체력 물약 2개를 산다(보스전 대비)', async () => {
  await openTab(page, '플레이');
  await page.getByRole('region', { name: '장소' }).getByRole('button', { name: '상점' }).click();
  const shop = page.getByRole('dialog', { name: '상점' });
  const have = (item: string) =>
    snap().then((s) => s.character.inventory.stacks.find((x) => x.item === item)?.count ?? 0);
  for (const [item, name, count] of [['health_potion', '체력 물약', 2]] as const) {
    const before = await have(item);
    await shop.getByRole('spinbutton', { name: '수량' }).fill(String(count));
    await shop
      .getByRole('list', { name: '구매 목록' })
      .getByRole('listitem')
      .filter({ hasText: name })
      .getByRole('button', { name: '구매' })
      .click();
    await shop
      .getByRole('alertdialog', { name: '거래 확인' })
      .getByRole('button', { name: '확인' })
      .click();
    await expect.poll(() => have(item)).toBe(before + count);
  }
  await shop.getByRole('button', { name: '닫기' }).click();
  await expect(shop).toBeHidden();
});

test('자동 발견: 살피기 버튼 없이 서 있기만 해도 힌트 1단계 → 2단계(방위) → 흔적이 드러난다', async () => {
  test.setTimeout(300_000);
  await walkTo(TRAIL[0]!);
  await openTab(page, '플레이');
  // there is no look-around action at all
  await expect(page.getByRole('button', { name: /주변 살피기|살펴보기/ })).toHaveCount(0);
  expect((await snap()).available_actions).not.toContain('look_around');
  // the engine raises the gauge every game ten minutes while the character stays in the trace radius
  await expect
    .poll(async () => (await events()).filter((e) => e.kind === 'exploration_hint').length, {
      timeout: 120_000,
      intervals: [500],
    })
    .toBeGreaterThanOrEqual(2);
  const hints = (await events()).filter((e) => e.kind === 'exploration_hint');
  expect(hints.map((h) => h.payload.step)).toEqual([1, 2]);
  expect(hints[1]!.payload.bearing, 'step 2 names a bearing').toBeTruthy();
  // gauge 6: the first trace point is revealed as a special action (an offer lasts game 2 hours, so
  // look at it right away), then the hints are checked in the log
  await expect
    .poll(async () => (await snap()).special_actions?.map((a) => a.target_id) ?? [], {
      timeout: 120_000,
      intervals: [200],
    })
    .toContain('tr_trail_mine_1');
  await openRail();
  await openTab(page, '플레이');
  await expect(page.getByRole('log')).toContainText(hints[0]!.text);
  await expect(page.getByRole('log')).toContainText(hints[1]!.text);
});

test('흔적 조사 3번(체인 완주) → 숨은 던전 발견', async () => {
  test.setTimeout(300_000);
  for (const [index, point] of TRAIL.entries()) {
    if (index > 0) await walkTo(point);
    const id = `tr_trail_mine_${index + 1}`;
    await investigate(id, index + 1, point);
  }
  await expect
    .poll(async () => (await snap()).places?.discovered_places.map((p) => p.id) ?? [], {
      timeout: 30_000,
    })
    .toContain('hidden_abandoned_mine');
  await openTab(page, '플레이');
  await expect(page.getByRole('log')).toContainText(/광산을 찾았다/);
});

test('던전: 입구에서 입장해 방을 하나씩 지나 클리어한다', async () => {
  test.setTimeout(420_000);
  await walkTo(ENTRANCE);
  await topUp();
  await openTab(page, '플레이');
  await page
    .getByRole('region', { name: '장소' })
    .getByRole('button', { name: /던전 입장/ })
    .click();
  await page.getByRole('alertdialog').getByRole('button', { name: '들어가서 싸운다' }).click();
  const dungeon = page.getByRole('region', { name: '던전' });
  // the first room can open with a fight: the battle screen comes before the dungeon screen
  await expect.poll(async () => (await snap()).dungeon?.dungeon_id).toBe('abandoned_mine');
  const cleared = async () => (await events()).some((e) => e.kind === 'dungeon_cleared');
  let sawDungeonScreen = false;
  const deadline = Date.now() + 300_000;
  while (Date.now() < deadline && !(await cleared())) {
    // the boss is strong for the level: use the fireball once as soon as the server offers it
    await settleBattle({ skill: true });
    if (await cleared()) break;
    const s = await snap();
    if (!s.dungeon) break; // the run ended (cleared or failed)
    if (!(await dungeon.isVisible())) {
      await page.waitForTimeout(300); // a fight is starting or ending: the battle screen replaces it
      continue;
    }
    sawDungeonScreen = true;
    await topUp();
    const trap = dungeon.getByRole('group', { name: '함정' });
    if (await trap.isVisible()) {
      await trap.getByRole('button', { name: '해제 시도' }).click();
    } else {
      const rest = dungeon.getByRole('button', { name: /^휴식/ });
      if ((await rest.count()) > 0 && (await rest.isEnabled())) {
        await rest.click();
        await page.waitForTimeout(500);
        continue; // let the server answer, then top up and walk on
      }
      const next = dungeon.getByRole('region', { name: '다음 방' }).getByRole('button');
      if ((await next.count()) > 0 && (await next.first().isEnabled())) await next.first().click();
    }
    await page.waitForTimeout(400);
  }
  expect(sawDungeonScreen, 'the dungeon screen showed between fights').toBe(true);
  expect(await cleared(), 'dungeon_cleared event').toBe(true);
  await expect.poll(async () => (await snap()).dungeon ?? null, { timeout: 30_000 }).toBeNull();
  await expect(dungeon).toBeHidden();
  // the clear summary (rooms, exp, gold, items) is a dialog to confirm
  const summary = resultDialog(page);
  await expect(summary).toContainText('던전 정복');
  await expect(summary).toContainText('폐광을 평정했다');
  await summary.getByRole('button', { name: '확인' }).click();
  await expect(summary).toBeHidden();
});

test('정착지: 재료를 팔고 방어구를 사서 착용한다', async () => {
  test.setTimeout(240_000);
  await walkTo(GATE);
  await openTab(page, '플레이');
  await page.getByRole('region', { name: '장소' }).getByRole('button', { name: '상점' }).click();
  const shop = page.getByRole('dialog', { name: '상점' });
  const gold0 = (await snap()).character.gold;
  await shop.getByRole('button', { name: '판매', exact: true }).first().click();
  await shop.getByRole('button', { name: /^재료 전부 팔기/ }).click();
  await shop.getByRole('button', { name: '확인' }).click();
  await expect.poll(async () => (await snap()).character.gold).toBeGreaterThan(gold0);
  const gold1 = (await snap()).character.gold;
  await shop
    .getByRole('group', { name: '거래 종류' })
    .getByRole('button', { name: '구매' })
    .click();
  const armor = shop.getByRole('list', { name: '구매 목록' }).getByRole('listitem').filter({
    hasText: '가죽 갑옷',
  });
  await armor.getByRole('button', { name: '구매' }).click();
  await shop
    .getByRole('alertdialog', { name: '거래 확인' })
    .getByRole('button', { name: '확인' })
    .click();
  await expect.poll(async () => (await snap()).character.gold).toBeLessThan(gold1);
  await shop.getByRole('button', { name: '닫기' }).click();
  await openTab(page, '캐릭터');
  await page.getByRole('tab', { name: '가방', exact: true }).click();
  await page
    .getByRole('list', { name: '가방 칸' })
    .getByRole('button', { name: /가죽 갑옷/ })
    .first() // the dungeon may have dropped one as well
    .click();
  // On the fast clock the cached snapshot can be one world event behind: the server then answers "stale
  // state" (409), the screen refetches and shows the reason, and the player presses again.
  const equip = page
    .getByRole('region', { name: /가죽 갑옷 상세/ })
    .getByRole('button', { name: /^장착/ });
  for (let attempt = 0; attempt < 3; attempt++) {
    await equip.click();
    const worn = await expect
      .poll(async () => (await snap()).character.equipment.armor, { timeout: 5000 })
      .toBe('leather_armor')
      .then(
        () => true,
        () => false,
      );
    if (worn) break;
  }
  expect((await snap()).character.equipment.armor).toBe('leather_armor');
  await page.getByRole('tab', { name: '상태', exact: true }).click();
  await expect(page.getByRole('list', { name: '장비 칸' })).toContainText('가죽 갑옷');
});

test('하루 정산: 게임 하루가 지나면 정산 줄이 로그에 남는다', async () => {
  test.setTimeout(300_000);
  await openTab(page, '플레이');
  // settlements before the sale ran with an empty purse (wage 0): wait for the next one, which can pay
  const settled = async () => (await events()).filter((e) => e.kind === 'upkeep_settled').length;
  const already = await settled();
  await expect.poll(settled, { timeout: 240_000, intervals: [1000] }).toBeGreaterThan(already);
  const paid = (await events()).filter((e) => e.kind === 'upkeep_settled').at(-1)!;
  expect(Number((paid.payload as { wage_paid?: number }).wage_paid)).toBeGreaterThan(0);
  await expect(page.getByRole('log')).toContainText('정산');
});

test('새로고침하면 서버 상태 그대로 복원된다', async () => {
  const before = await snap();
  await page.reload();
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('레온');
  await page.getByRole('tab', { name: '상태', exact: true }).click();
  await expect(page.getByRole('list', { name: '장비 칸' })).toContainText('가죽 갑옷');
  await openTab(page, '부대');
  await expect(page.getByRole('region', { name: '부대' })).toContainText(
    before.army.units[0]!.name,
  );
  await openTab(page, '플레이');
  // the log reloads only the recent window of events (the settlement may have scrolled out of it)
  await expect(page.getByRole('log').getByRole('listitem').first()).toBeVisible();
  const after = await snap();
  expect(after.character.equipment.armor).toBe('leather_armor');
  expect(after.army.units.length).toBe(before.army.units.length);
});
