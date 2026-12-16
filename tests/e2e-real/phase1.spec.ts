import { expect, test, type Page } from '@playwright/test';
import {
  battleRegion,
  fight,
  moveTo,
  moveUntilBattle,
  openTab,
  resultDialog,
  serverSnapshot,
} from './helpers';

// PHASE 1 on the real engine (fixed seed, scaled clock). One serial story per viewport against its own
// freshly started world-engine (see playwright.real.config.ts); every wait polls server state, no sleeps.
test.describe.configure({ mode: 'serial' });

const WALKS: Array<[number, number]> = [
  [24, 60],
  [20, 64],
  [26, 58],
  [22, 66],
  [28, 62],
];

let page: Page;
const trail: string[] = [];
let nearbyFrames = 0;

test.beforeAll(async ({ browser }) => {
  page = await (await browser.newContext()).newPage();
  page.on('console', (m) => m.type() === 'error' && trail.push(`console: ${m.text()}`));
  page.on('pageerror', (e) => trail.push(`pageerror: ${e.message}`));
  page.on('websocket', (ws) =>
    ws.on('framereceived', (f) => {
      const text = String(f.payload);
      if (text.includes('"nearby_updated"')) nearbyFrames += 1;
      if (!text.includes('"kind":"battle_frame"') && !text.includes('"nearby_updated"'))
        trail.push(`ws: ${text.slice(0, 160)}`);
    }),
  );
  await page.goto('/');
  await openTab(page, '캐릭터');
  await expect(page.getByRole('region', { name: '캐릭터' })).toContainText('레온');
});

test.afterAll(async () => page.context().close());

// eslint-disable-next-line no-empty-pattern -- Playwright needs the fixtures destructuring
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus) {
    await info.attach('trail', { body: trail.join('\n'), contentType: 'text/plain' });
    await page.screenshot({ path: `test-results/real/${info.project.name}-${info.line}.png` });
  }
});

const play = () => openTab(page, '플레이');
const moveToggle = (name: '달리기로 전환' | '걷기로 전환') =>
  page.getByRole('button', { name, exact: true });

/** Closes a finished battle's result dialog. */
async function dismissResult() {
  await resultDialog(page).getByRole('button', { name: '확인' }).click();
  await expect(battleRegion(page)).toBeHidden();
}

/** Plays a battle that is on screen to its end with the auto attack (the walk resumes on the server). */
async function settleBattle() {
  if (await battleRegion(page).isVisible()) {
    await fight(page, {});
    await dismissResult();
  }
}

test('주변 목록: 패널에 항목이 보이고 서버 갱신(nearby_updated)에 따라 바뀐다', async () => {
  await play();
  await openTab(page, '지도'); // the nearby list lives under the map
  const nearby = page.getByRole('region', { name: '주변' });
  await expect(nearby).toBeVisible();
  // the engine publishes the list every game ten minutes; an empty moment is possible, so poll
  await expect(nearby.getByRole('button', { name: /자세히$/ }).first()).toBeVisible({
    timeout: 45_000,
  });
  // the server keeps pushing the list (every game ten minutes) and the panel follows
  await expect.poll(() => nearbyFrames, { timeout: 30_000 }).toBeGreaterThanOrEqual(2);
  const snap = await serverSnapshot(page);
  expect(snap.available_actions).toContain('approach_nearby');
});

test('이동 서술(narration)과 달리기 전환: 스태미나가 서버 값대로 줄어든다', async () => {
  test.setTimeout(240_000);
  const before = (await serverSnapshot(page)).character.stamina!;
  expect(before.current).toBe(before.max);
  await moveTo(page, 24, 56); // a long walk north (> 3 km, so narration lines are due)
  await play();
  // An encounter can interrupt the walk at any time: play such a battle out (the server resumes the
  // walk afterwards) and carry on. Toggle to running as soon as the move is on.
  const toRun = moveToggle('달리기로 전환');
  await expect
    .poll(
      async () => {
        await settleBattle();
        return toRun.isVisible();
      },
      { timeout: 90_000, intervals: [250] },
    )
    .toBe(true);
  await toRun.click();
  await expect(moveToggle('걷기로 전환')).toBeVisible();
  await expect
    .poll(async () => (await serverSnapshot(page)).movement?.mode, { timeout: 15_000 })
    .toBe('run');
  // narration lines are ambient log entries
  await expect
    .poll(
      async () => {
        await settleBattle();
        return page.locator('li[data-narration]').count();
      },
      { timeout: 90_000, intervals: [500] },
    )
    .toBeGreaterThan(0);
  // running costs stamina; the server value is what the bar shows
  await expect
    .poll(async () => (await serverSnapshot(page)).character.stamina!.current, { timeout: 30_000 })
    .toBeLessThan(before.max);
  await openTab(page, '캐릭터');
  await expect(page.getByRole('meter', { name: '스태미나' }).first()).toBeVisible();
  const stamina = (await serverSnapshot(page)).character.stamina!;
  await expect
    .poll(
      async () =>
        Number(
          await page.getByRole('meter', { name: '스태미나' }).first().getAttribute('aria-valuenow'),
        ),
      { timeout: 15_000 },
    )
    .toBeLessThanOrEqual(stamina.current + 5);
});

test('조우 → 전투 → 승리 → 이동 이어가기(continue_after_battle)', async () => {
  await play();
  await moveUntilBattle(page, WALKS);
  await expect(battleRegion(page)).toBeVisible();
  const log = await fight(page, { tame: true });
  expect(log.title).toBe('승리');
  await dismissResult();
  // the server either resumed the interrupted walk ("싸움을 마치고 다시 길을 나선다") or, when HP is
  // low, stopped it and asks (paused_move low_hp). Either is a server decision shown as is.
  await expect
    .poll(
      async () => {
        const snap = await serverSnapshot(page);
        if (snap.paused_move) return `paused:${snap.paused_move.reason}`;
        return snap.movement ? 'resumed' : 'arrived';
      },
      { timeout: 30_000 },
    )
    .not.toBe('pending');
  const snap = await serverSnapshot(page);
  if (snap.paused_move) {
    expect(snap.paused_move.reason).toBe('low_hp');
    await expect(page.getByRole('region', { name: '멈춘 이동' })).toContainText('체력이 너무 낮다');
  } else {
    await play();
    await expect(page.getByRole('log')).toContainText(/싸움을 마치고 다시 길을 나선다|도착/);
  }
});

test('낮은 HP·도주로 이동이 멈추면 휴식 선택 → HP 가 오른다', async () => {
  test.setTimeout(240_000);
  await play();
  const card = page.getByRole('region', { name: '멈춘 이동' });
  let snap = await serverSnapshot(page);
  // Flee from encounters until the server has stopped the move AND something is hurt (rest is offered
  // only then: at full HP the card has just "계속 이동"; a flee at full HP can leave no scratch).
  for (let i = 0; i < 6; i++) {
    const hurtNow =
      snap.character.hp < snap.character.stats.max_hp ||
      snap.army.units.some((u) => u.hp < u.stats.max_hp);
    if (snap.paused_move && hurtNow) break;
    if (snap.paused_move) {
      await card.getByRole('button', { name: '계속 이동' }).click();
      await expect.poll(async () => (await serverSnapshot(page)).paused_move ?? null).toBeNull();
    }
    await moveUntilBattle(page, WALKS);
    const fled = await fight(page, { flee: true });
    expect(fled.title).toBe('도주 성공');
    await dismissResult();
    snap = await serverSnapshot(page);
  }
  expect(snap.paused_move, 'the server stopped the move after a flee').toBeTruthy();
  // Passive recovery runs on the same fast clock: a scratch can be healed again before the rest is
  // offered ("already full"). Then the choice is only "계속 이동" and there is nothing to rest from.
  const restOffered = await expect
    .poll(async () => (await serverSnapshot(page)).available_actions, { timeout: 5000 })
    .toContain('rest')
    .then(
      () => true,
      () => false,
    );
  if (!restOffered) {
    test.info().annotations.push({ type: 'note', description: 'healed before rest was offered' });
    return;
  }
  await expect(card).toBeVisible();
  snap = await serverSnapshot(page);
  const hpBefore = snap.character.hp;
  const hurt = snap.character.hp < snap.character.stats.max_hp;
  const unitBefore = snap.army.units.find((u) => u.hp < u.stats.max_hp);
  await card.getByRole('button', { name: '휴식' }).click();
  // The rest is short at this clock scale, so the transient "휴식 중" displays come first; the
  // recovered values stay true afterwards and are checked last.
  await openTab(page, '캐릭터');
  await expect(
    page
      .getByRole('status')
      .filter({ hasText: /휴식 중/ })
      .first(),
  ).toBeVisible();
  if (unitBefore) {
    await openTab(page, '부대');
    await expect(page.getByRole('region', { name: '부대' })).toContainText('휴식 중');
    await expect(page.getByRole('meter', { name: `${unitBefore.name} HP` })).toBeVisible();
  }
  if (hurt) {
    await expect
      .poll(async () => (await serverSnapshot(page)).character.hp, { timeout: 30_000 })
      .toBeGreaterThan(hpBefore);
    await openTab(page, '캐릭터');
    const hpMeter = page.getByRole('meter', { name: 'HP', exact: true });
    await expect
      .poll(async () => Number(await hpMeter.first().getAttribute('aria-valuenow')), {
        timeout: 15_000,
      })
      .toBeGreaterThan(hpBefore);
  } else {
    test.info().annotations.push({ type: 'note', description: 'HP was already full' });
  }
  if (unitBefore) {
    await expect
      .poll(
        async () => (await serverSnapshot(page)).army.units.find((u) => u.id === unitBefore.id)!.hp,
        { timeout: 30_000 },
      )
      .toBeGreaterThan(unitBefore.hp);
  } else {
    test.info().annotations.push({
      type: 'note',
      description: 'no hurt army unit (no capture or all full): unit recovery not exercised',
    });
  }
});

test('세계 소식: 세력 틱 뒤 세력·사건 소식 줄이 나타난다', async () => {
  // faction ticks run every six game hours; the rest above advanced the clock
  await expect
    .poll(
      async () => {
        const res = await page.request.get('/api/worlds/dev/events?limit=200');
        const body = (await res.json()) as { events?: Array<{ kind: string; text: string }> };
        return (body.events ?? []).filter((e) => e.kind === 'chief_action').length;
      },
      { timeout: 90_000, intervals: [500] },
    )
    .toBeGreaterThan(0);
  const res = await page.request.get('/api/worlds/dev/events?limit=200');
  const body = (await res.json()) as { events: Array<{ kind: string; text: string }> };
  const line = body.events.find((e) => e.kind === 'chief_action')!;
  await play();
  if (await page.getByRole('region', { name: '세계 소식 요약' }).isVisible()) {
    const summary = page.getByRole('region', { name: '세계 소식 요약' });
    await summary.getByRole('button').first().click(); // phone: the compact news opens
  }
  await expect(page.getByText(line.text).first()).toBeVisible({ timeout: 15_000 });
});

test('화면: 긴 기록이 쌓인 뒤에도 페이지 스크롤이 생기지 않는다', async () => {
  await play();
  for (const [width, height] of [
    [1280, 800],
    [1440, 900],
    [1512, 982],
    [1920, 1080],
    [2560, 1080],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    const m = await page.evaluate(() => ({
      sh: document.documentElement.scrollHeight,
      sw: document.documentElement.scrollWidth,
      ih: innerHeight,
      iw: innerWidth,
    }));
    expect(m.sh, `${width}x${height} height`).toBeLessThanOrEqual(m.ih);
    expect(m.sw, `${width}x${height} width`).toBeLessThanOrEqual(m.iw);
  }
});
