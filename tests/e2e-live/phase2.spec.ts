import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  battleRegion,
  fight,
  moveTo,
  openTab,
  resultDialog,
  serverSnapshot,
} from '../e2e-real/helpers';

/**
 * PHASE 2 core loop on the running play-test server (60x clock, world kept between runs):
 * settlement → shop buy/sell → travel with a battle → dungeon (rooms, boss, summary) → army → codex → item card.
 * Every wait polls server state (`/snapshot`), never fixed sleeps, so it holds at any clock speed.
 * Gap: trace-based discovery (look-around / auto discovery) is not built yet, so the dungeon is entered
 * through a known entrance (the place card's 던전 입장), not found by tracking.
 */
test.describe.configure({ mode: 'serial' });

const SHOTS = process.env.E2E_SHOT_DIR ?? 'test-results/live-shots';
const GATE: [number, number] = [30, 70]; // 아르덴 성문 (settlement)
const WILD: Array<[number, number]> = [
  [24, 60],
  [20, 56],
  [26, 62],
  [22, 54],
  [28, 58],
];

let page: Page;
const trail: string[] = [];

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  await page.goto('/');
  // a clear summary of an earlier run is shown until acknowledged in this browser: acknowledge it
  const old = page.locator('[aria-labelledby="dungeon-summary-title"]');
  const shown = await old.waitFor({ state: 'visible', timeout: 5000 }).then(
    () => true,
    () => false,
  );
  if (shown) await old.getByRole('button', { name: '확인' }).click();
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toBeVisible();
});
test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) {
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
    console.log(`trail:\n${trail.join('\n')}`);
  }
});

const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${name}.png` });
const battleResult = () => page.locator('[aria-labelledby="battle-result-title"]');
const dungeonSummary = () => page.locator('[aria-labelledby="dungeon-summary-title"]');
const shop = () => page.getByRole('dialog', { name: '상점' });

async function dismissBattleResult() {
  await battleResult().getByRole('button', { name: '확인' }).click();
  await expect(battleRegion(page)).toBeHidden();
}

const seen = { terrains: new Set<string>(), skillButtons: [] as string[][], battles: 0 };

/** Verifies the battle screen against server data, then plays it out with auto. */
async function playBattleOut() {
  await expect(battleRegion(page)).toBeVisible();
  const bg = page.getByTestId('battle-background');
  await expect(bg).toBeVisible();
  const terrain = (await bg.getAttribute('data-terrain')) ?? '';
  expect(terrain).not.toBe('');
  seen.terrains.add(terrain);
  const labels = await page
    .getByRole('region', { name: '전투 입력' })
    .getByRole('button')
    .evaluateAll((bs) => bs.map((b) => (b.textContent ?? '').trim()));
  const skills = labels.filter((l) => !/자동/.test(l));
  // one button per skill: no label twice
  expect(new Set(skills).size).toBe(skills.length);
  seen.skillButtons.push(skills);
  seen.battles += 1;
  if (seen.battles === 1) await shot('battle-terrain-skills');
  await fight(page, {});
  await dismissBattleResult();
}

/** Walk to a point; any battle on the way is played out (the server resumes the walk afterwards). */
async function travelTo(x: number, y: number) {
  const here = (await serverSnapshot(page)).character as unknown as {
    position: { type: string; point?: { x: number; y: number } };
  };
  const p = here.position.point;
  if (p && Math.hypot(p.x - x, p.y - y) < 1) return; // already there (the server rejects a zero-length walk)
  // a walk the server already runs to this point (e.g. resumed after a battle) is waited out; a walk to
  // somewhere else (left over from an earlier run on this kept world) is cancelled first
  const run = (await serverSnapshot(page)).movement as {
    path: { points: Array<{ x: number; y: number }> };
  } | null;
  const end = run?.path.points.at(-1);
  if (end && Math.hypot(end.x - x, end.y - y) > 1.5) {
    await openTab(page, '캐릭터');
    await page.getByRole('button', { name: '이동 취소' }).first().click();
    await expect.poll(async () => (await serverSnapshot(page)).movement).toBeNull();
  }
  if ((await serverSnapshot(page)).movement === null) {
    // a map click can be swallowed while the page refetches after a battle: close the card and retry
    for (let attempt = 1; ; attempt++) {
      try {
        await moveTo(page, x, y);
        break;
      } catch (e) {
        if (attempt >= 3) throw e;
        const close = page.getByRole('button', { name: '닫기', exact: true });
        if (await close.first().isVisible()) await close.first().click();
        await page.waitForTimeout(1500);
      }
    }
  }
  await expect
    .poll(
      async () => {
        if (await battleRegion(page).isVisible()) {
          await playBattleOut();
          return 'battle';
        }
        const s = await serverSnapshot(page);
        if (s.paused_move) {
          // the server stopped the walk (low HP, ...): rest first, then carry on
          const card = page.getByRole('region', { name: '멈춘 이동' });
          const rest = card.getByRole('button', { name: '휴식' });
          const go = card.getByRole('button', { name: '계속 이동' });
          if (await can(rest)) await rest.click();
          else if (await can(go)) await go.click();
          return 'paused';
        }
        return s.movement === null && s.encounter === null ? 'arrived' : 'walking';
      },
      { timeout: 1_200_000, intervals: [300] },
    )
    .toBe('arrived');
}

/** A button that exists and is enabled now (Locator.isEnabled would wait for a missing element). */
async function can(l: Locator) {
  return (await l.count()) > 0 && (await l.first().isEnabled());
}

async function placeCard() {
  await openTab(page, '플레이');
  const card = page.getByRole('region', { name: '장소', exact: true });
  await expect(card).toBeVisible();
  return card;
}

test('정착지로 이동하면 장소 카드에 상점이 보인다', async () => {
  test.setTimeout(700_000);
  const pos = (await serverSnapshot(page)).character as unknown as {
    position: { type: string; point?: { x: number; y: number } };
  };
  if (!(pos.position.type === 'at_node')) await travelTo(...GATE);
  const card = await placeCard();
  await expect(card.getByRole('button', { name: '상점' })).toBeVisible({ timeout: 60_000 });
  await shot('settlement-place-card');
});

test('상점: 구매와 판매는 인라인 확인 뒤에만 서버로 간다', async () => {
  const card = await placeCard();
  await card.getByRole('button', { name: '상점' }).click();
  await expect(shop()).toBeVisible();
  const goldOf = async () => (await serverSnapshot(page)).character as unknown as { gold: number };
  // sell: 판매 → 확인 (inline toggle on the same row)
  await shop().getByRole('button', { name: '판매', exact: true }).first().click();
  const g1 = (await goldOf()).gold;
  const row = shop().getByRole('list', { name: '판매 목록' }).getByRole('listitem').first();
  await row.getByRole('button', { name: '판매' }).click();
  expect((await goldOf()).gold).toBe(g1);
  await shot('shop-sell-confirm');
  await row.getByRole('button', { name: '확인' }).click();
  await expect.poll(async () => (await goldOf()).gold).toBeGreaterThan(g1);
  // buy (after selling, which also frees a bag slot): question dialog, nothing sent before 확인
  await shop().getByRole('button', { name: '구매', exact: true }).first().click();
  const g0 = (await goldOf()).gold;
  const buy = shop().getByRole('list', { name: '구매 목록' }).getByRole('button', { name: '구매' });
  await buy.first().click();
  const ask = shop().getByRole('alertdialog', { name: '거래 확인' });
  await expect(ask).toBeVisible();
  expect((await goldOf()).gold).toBe(g0);
  await ask.getByRole('button', { name: '확인' }).click();
  await expect.poll(async () => (await goldOf()).gold).toBeLessThan(g0);
  await expect(ask).toBeHidden();
  await expect(shop().getByRole('list', { name: '이번 방문 거래 내역' })).toBeHidden(); // collapsed <details>
  await shop().getByRole('button', { name: '닫기' }).click();
  await expect(shop()).toBeHidden();
});

test('이동 중 전투: 지형 배경과 스킬 버튼(스킬당 하나)', async () => {
  test.setTimeout(3_000_000);
  // walk the wilderness until at least one battle was played; a walk may meet nothing (server rolls)
  for (const [x, y] of WILD) {
    if (seen.battles > 0) break;
    await travelTo(x, y);
  }
  expect(seen.battles, 'no encounter in any walk').toBeGreaterThan(0);
  expect([...seen.terrains].every((t) => t.length > 0)).toBe(true);
  expect(seen.skillButtons.at(-1)!.length).toBeGreaterThan(0);
});

test('던전: 알려진 입구에서 입장 → 방 → 보스 → 클리어 요약은 한 번만', async () => {
  test.setTimeout(3_000_000);
  const snap = await serverSnapshot(page);
  const ent = (
    snap as unknown as {
      places: { discovered_places: Array<{ kind: string; point: { x: number; y: number } }> };
    }
  ).places.discovered_places.find((p) => p.kind === 'dungeon');
  expect(ent, 'a discovered dungeon place is needed (trace discovery is deferred)').toBeTruthy();
  // a run already in progress (kept world, interrupted earlier run) is resumed, not restarted
  if (!(await page.getByRole('region', { name: '던전' }).isVisible())) {
    await travelTo(ent!.point.x, ent!.point.y);
    const card = await placeCard();
    await card.getByRole('button', { name: /^던전 입장/ }).click();
    await shot('dungeon-entry-confirm');
    const entry = page.getByRole('alertdialog').filter({ hasText: '들어갈까요' });
    await expect(entry).toBeVisible();
    await entry.getByRole('button', { name: '들어가서 싸운다' }).click();
  }

  const dungeon = page.getByRole('region', { name: '던전' });
  // entering starts the entrance room battle first, so the dungeon screen may come after it
  await expect(dungeon.or(battleRegion(page)).first()).toBeVisible();
  const kinds = new Set<string>();
  const want = ['보물', '함정', '휴식'];
  const deadline = Date.now() + 1_500_000;
  while (Date.now() < deadline && !(await dungeonSummary().isVisible())) {
    if (await battleRegion(page).isVisible()) {
      await playBattleOut();
      continue;
    }
    if (!(await dungeon.isVisible())) {
      await page.waitForTimeout(300);
      continue;
    }
    const room = page.getByRole('article', { name: '현재 방' });
    kinds.add(((await room.getByRole('heading').first().textContent()) ?? '').trim());
    const trap = room.getByRole('button', { name: '해제 시도' });
    const rest = room.getByRole('button', { name: /^휴식/ });
    if (await can(trap)) {
      await shot('dungeon-trap');
      await trap.click();
    } else if (await can(rest)) {
      await shot('dungeon-rest');
      await rest.click();
    }
    // next room: prefer a kind not seen yet (treasure / trap / rest), otherwise the first choice
    const choices = page.getByRole('region', { name: '다음 방' }).getByRole('button');
    const n = await choices.count();
    if (n > 0) {
      let pick: Locator = choices.first();
      for (let i = 0; i < n; i++) {
        const t = (await choices.nth(i).textContent()) ?? '';
        if (want.some((k) => t.includes(k) && ![...kinds].some((s) => s.includes(k)))) {
          pick = choices.nth(i);
          break;
        }
      }
      if (await can(pick)) await pick.click();
    }
    await page.waitForTimeout(400);
  }
  await expect(dungeonSummary()).toBeVisible();
  test.info().annotations.push({ type: 'room kinds', description: [...kinds].join(', ') });
  console.log('dungeon room kinds seen:', [...kinds].join(', '));
  await shot('dungeon-summary');
  await dungeonSummary().getByRole('button', { name: '확인' }).click();
  await expect(dungeonSummary()).toBeHidden();
  // shown once: a reload does not bring the summary back
  await page.reload();
  await expect(page.getByRole('tab').first()).toBeVisible();
  await expect(dungeonSummary()).toBeHidden();
  expect(await page.getByRole('region', { name: '던전' }).isVisible()).toBe(false);
});

test('부대 탭: 사기, 슬롯, 정산 예상, 급식', async () => {
  // wide desktop: the 부대/전술 tab next to the play log; phone and medium: the 부대 bottom tab
  const armyTab = page.getByRole('tab', { name: /^부대/ }).filter({ visible: true });
  if (await armyTab.count()) await armyTab.first().click();
  const army = page.getByRole('region', { name: '부대' }).first();
  await expect(army.getByLabel('지휘 슬롯').first()).toBeVisible();
  await expect(page.getByRole('meter', { name: /사기$/ }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: '다음 정산 예상' })).toBeVisible();
  await shot('army-tab');
  const feed = page.getByRole('button', { name: /급식/ }).first();
  if (await can(feed)) {
    const before = (await serverSnapshot(page)).army.units.length;
    await feed.click();
    await expect(page.getByRole('button', { name: /급식/ }).first()).toBeVisible();
    expect((await serverSnapshot(page)).army.units.length).toBe(before);
  }
});

test('도감: 발견한 항목이 목록에 보인다', async () => {
  await openTab(page, '도감');
  const codex = page.getByRole('region', { name: '도감' });
  await expect(codex).toBeVisible();
  await expect(codex.getByRole('list').getByRole('listitem').first()).toBeVisible();
  await shot('codex');
});

test('아이템 상세 카드', async () => {
  await openTab(page, '캐릭터');
  await page.getByRole('tab', { name: '가방', exact: true }).click();
  const cell = page.getByRole('list', { name: '가방 칸' }).getByRole('button').first();
  await cell.click();
  await expect(page.getByRole('region', { name: /상세$/ })).toBeVisible();
  await shot('item-detail');
  await page.getByRole('region', { name: /상세$/ }).getByRole('button', { name: '닫기' }).click();
  expect(await resultDialog(page).count()).toBe(0);
});
