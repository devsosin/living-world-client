import { expect, test, type Page, type Route } from '@playwright/test';
import { openTab } from './helpers';

/**
 * Battle replay cases a real server cannot produce yet (CLT-151 / #261): an old rule_version badge, an unknown
 * format_version, a 200 vs 200 record, paging of the record list (21+ records). The world is the real engine of the
 * lane (snapshot, character id); only `/api/characters/:id/battles` and `/api/battles/:id/replay` are answered
 * here from fixtures. The mock replay body is plain JSON; the client reads it like the server's zstd body.
 */
const RULE = 1;
const PAGE = 20;
const TOTAL = 25;

const record = (id: number, over: Record<string, unknown> = {}) => ({
  battle_id: id,
  ended_at_ms: Date.UTC(2026, 11, 16, 9, 0) - id * 60_000,
  result: { type: 'victory', experience: 5, gold: 1, drops: [] },
  summary: `승리 · 기록 ${id}`,
  units: 2,
  ticks: 40,
  highlight: false,
  size_bytes: 900,
  rule_version: RULE,
  format_version: 1,
  rule_outdated: false,
  ...over,
});

type Delta = {
  battle_id: number;
  tick: number;
  units: number[][];
  cd: never[];
  events: never[];
};

/** `perSide` vs `perSide` units walking toward each other for `ticks` ticks (one keyframe at 0 and one at the end). */
function bigReplay(id: number, perSide: number, ticks: number) {
  const n = perSide * 2;
  const cols = 20;
  const pos = (slot: number, tick: number) => {
    const ally = slot < perSide;
    const k = ally ? slot : slot - perSide;
    const x = (ally ? 8 : 112) + (ally ? 1 : -1) * Math.min(tick, 40) * 0.5 + (k % cols) * 0.5;
    return [slot, Math.round(x * 100), Math.round((10 + Math.floor(k / cols) * 6) * 100), 40, 0, 1];
  };
  const frame = (tick: number): Delta => ({
    battle_id: id,
    tick,
    units: Array.from({ length: n }, (_, s) => pos(s, tick)),
    cd: [],
    events: [],
  });
  return {
    start: {
      battle_id: id,
      map: { width: 120, height: 80 },
      tick_ms: 200,
      max_ticks: ticks + 50,
      units: Array.from({ length: n }, (_, i) => ({
        id: i + 1,
        side: i < perSide ? 'allied' : 'hostile',
        is_player: i === 0,
        max_hp: 40,
        max_mp: 0,
        appearance: i < perSide ? { mercenary: true } : { species: 'wolf' },
      })),
      setting: { terrain: 'plain' },
    },
    keyframes: [frame(0), frame(ticks)],
    deltas: Array.from({ length: ticks }, (_, i) => frame(i + 1)),
  };
}

const replayBody = (route: Route, body: unknown, headers: { format: number; outdated: boolean }) =>
  route.fulfill({
    status: 200,
    contentType: 'application/octet-stream',
    headers: {
      'X-Format-Version': String(headers.format),
      'X-Rule-Outdated': String(headers.outdated),
      'X-Current-Rule-Version': String(RULE),
    },
    body: JSON.stringify(body),
  });

async function mockRecords(page: Page, records: Array<ReturnType<typeof record>>) {
  const asked: string[] = [];
  await page.route('**/api/characters/*/battles*', async (route) => {
    const url = new URL(route.request().url());
    asked.push(url.search);
    const before = url.searchParams.get('before');
    const limit = Number(url.searchParams.get('limit') ?? PAGE);
    const rest = before === null ? records : records.filter((r) => r.battle_id < Number(before));
    const rows = rest.slice(0, limit);
    const more = rest.length > rows.length;
    await route.fulfill({
      json: {
        battles: rows,
        current_rule_version: RULE,
        ...(more ? { next_before: rows[rows.length - 1]!.battle_id } : {}),
      },
    });
  });
  return asked;
}

async function openRecords(page: Page) {
  await page.goto('/');
  await openTab(page, '플레이');
  await page.getByRole('button', { name: '지난 전투 기록' }).click();
  await expect(page.getByRole('dialog', { name: '전투 기록' })).toBeVisible();
}

test('옛 규칙 버전 기록은 목록과 재생 화면에 배지가 붙고 그대로 재생된다', async ({ page }) => {
  await mockRecords(page, [
    record(901, { summary: '승리 · 옛 기록', rule_version: 0, rule_outdated: true }),
  ]);
  await page.route('**/api/battles/901/replay', (r) =>
    replayBody(r, bigReplay(901, 2, 40), { format: 1, outdated: true }),
  );
  await openRecords(page);
  await expect(page.getByText('옛 규칙 버전', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '승리 · 옛 기록 다시 보기' }).click();
  await expect(page.getByTestId('rule-outdated')).toBeVisible();
  await expect(page.getByRole('slider', { name: '재생 위치' })).toBeVisible();
});

test('알 수 없는 format_version 은 "더 이상 재생할 수 없습니다" 로 안내한다', async ({ page }) => {
  await mockRecords(page, [record(902, { summary: '승리 · 새 형식', format_version: 99 })]);
  await page.route('**/api/battles/902/replay', (r) =>
    replayBody(r, { anything: true }, { format: 99, outdated: false }),
  );
  await openRecords(page);
  await page.getByRole('button', { name: '승리 · 새 형식 다시 보기' }).click();
  await expect(
    page.getByRole('alert').filter({ hasText: '더 이상 재생할 수 없습니다' }),
  ).toBeVisible();
  await expect(page.getByRole('slider', { name: '재생 위치' })).toHaveCount(0);
});

test('200 대 200 큰 기록도 열리고 끝까지 재생된다', async ({ page }) => {
  await mockRecords(page, [record(903, { summary: '승리 · 대규모', units: 400, ticks: 120 })]);
  await page.route('**/api/battles/903/replay', (r) =>
    replayBody(r, bigReplay(903, 200, 120), { format: 1, outdated: false }),
  );
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openRecords(page);
  await page.getByRole('button', { name: '승리 · 대규모 다시 보기' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: '아군 200명 · 적 200명 생존' }),
  ).toBeVisible({
    timeout: 30_000,
  });
  const slider = page.getByRole('slider', { name: '재생 위치' });
  await expect(slider).toHaveAttribute('max', '120');
  await slider.fill('120');
  await expect(slider).toHaveAttribute('aria-valuetext', '틱 120 / 120');
  expect(errors).toEqual([]);
});

test('기록이 20건을 넘으면 더 보기로 다음 쪽을 이어 붙인다', async ({ page }) => {
  const records = Array.from({ length: TOTAL }, (_, i) => record(TOTAL - i));
  const asked = await mockRecords(page, records);
  await openRecords(page);
  const list = page.getByRole('list', { name: '전투 기록 목록' });
  await expect(list.getByRole('listitem')).toHaveCount(PAGE);
  await page.getByRole('button', { name: '더 보기' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(TOTAL);
  await expect(page.getByRole('button', { name: '더 보기' })).toHaveCount(0);
  expect(asked[0]).toContain('limit=20');
  expect(asked[1]).toContain(`before=${TOTAL - PAGE + 1}`);
});
