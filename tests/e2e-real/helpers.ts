import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Phone and medium desktop show one panel per tab (bottom tabs / reference tabs); wide desktop has no
 * visible tab. Only one tab with a given name is visible at a time.
 */
export async function openTab(
  page: Page,
  name: '플레이' | '캐릭터' | '지도' | '부대' | '도감' | '주변',
) {
  const tab = page.getByRole('tab', { name, exact: true }).filter({ visible: true });
  if (await tab.isVisible()) await tab.click();
  // The play panel has its own sub-tabs: the log and the army/tactics sheet share one column.
  const sub = { 플레이: '플레이 로그', 부대: '부대/전술' }[name as string];
  if (sub) {
    const subTab = page.getByRole('tab', { name: sub, exact: true }).filter({ visible: true });
    if (await subTab.isVisible()) await subTab.click();
  }
}

/** Game seconds from the server snapshot (the source of truth), not from the rendered clock. */
export async function serverGameSeconds(page: Page): Promise<number> {
  const res = await page.request.get('/api/worlds/dev/snapshot');
  expect(res.ok()).toBe(true);
  const snap = (await res.json()) as { clock: { game_time_seconds: number } };
  return snap.clock.game_time_seconds;
}

/** Client coordinates of a map point, through the zoomed layer's own screen matrix. */
export async function mapPointToClient(page: Page, x: number, y: number) {
  return page.evaluate(
    ([px, py]) => {
      const g = document.querySelector('svg[aria-label="월드 지도"] > g') as SVGGraphicsElement;
      const m = g.getScreenCTM()!;
      return { x: m.a * px + m.e, y: m.d * py + m.f };
    },
    [x, y],
  );
}

/** Select a point on the map, wait for the server's path preview, then confirm. */
export async function moveTo(
  page: Page,
  x: number,
  y: number,
  opts: { doubleClick?: boolean } = {},
) {
  await openTab(page, '지도');
  const p = await mapPointToClient(page, x, y);
  await page.mouse.click(p.x, p.y);
  const confirm = page.getByRole('button', { name: '여기로 이동' });
  await expect(page.getByRole('status').filter({ hasText: /km/ })).toBeVisible();
  await expect(confirm).toBeEnabled();
  if (opts.doubleClick) await confirm.dblclick();
  else await confirm.click();
}

/** Click on the battle field at a fraction of its box (0..1), e.g. toward the enemy or an edge. */
export async function clickField(page: Page, fx: number, fy: number) {
  const box = await page.getByRole('img', { name: /^전투 필드/ }).boundingBox();
  expect(box).not.toBeNull();
  await page.mouse.click(box!.x + box!.width * fx, box!.y + box!.height * fy);
}

export const battleRegion = (page: Page) => page.getByRole('region', { name: '전투 화면' });
export const resultDialog = (page: Page) => page.getByRole('dialog');

export interface FightPlan {
  /** Use 화염구 as soon as the server offers it: once (true) or every time it is offered ('repeat'). */
  skill?: boolean | 'repeat';
  /** Click the field once (tap-to-move) before anything else. */
  manualMove?: boolean;
  /** Keep trying 포획 whenever the server enables it. */
  tame?: boolean;
  /** Fraction of the field to click to run to the left edge (flee zone). */
  flee?: boolean;
}

export interface FightLog {
  usedSkill: boolean;
  moved: boolean;
  tameClicks: number;
  /** The result dialog lists a captured monster. */
  tamed: boolean;
  title: string;
}

async function enabled(button: Locator) {
  return (await button.count()) > 0 && (await button.first().isEnabled());
}

/** Plays one battle to its result dialog, using only what the server enables. */
export async function fight(page: Page, plan: FightPlan, timeoutMs = 100_000): Promise<FightLog> {
  const log: FightLog = { usedSkill: false, moved: false, tameClicks: 0, tamed: false, title: '' };
  const fireball = page.getByRole('button', { name: /화염구/ });
  const tame = page.getByRole('button', { name: /^(\d)?\s*포획/ });
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await resultDialog(page).isVisible()) break;
    if (plan.flee) {
      await clickField(page, 0.01, 0.5);
    } else {
      if (plan.manualMove && !log.moved) {
        await clickField(page, 0.6, 0.5);
        log.moved = true;
        await expect(page.getByText('직접 이동 중')).toBeVisible();
      }
      if (plan.skill && (plan.skill === 'repeat' || !log.usedSkill) && (await enabled(fireball))) {
        await fireball.first().click();
        log.usedSkill = true;
      }
      if (plan.tame && (await enabled(tame))) {
        await tame.first().click();
        log.tameClicks += 1;
      }
    }
    await page.waitForTimeout(250);
  }
  await expect(resultDialog(page)).toBeVisible();
  log.tamed = (await resultDialog(page).getByText('포획한 몬스터').count()) > 0;
  log.title = (await resultDialog(page).getByRole('heading', { level: 2 }).innerText()).trim();
  return log;
}

export interface SnapshotLite {
  character: {
    hp: number;
    mp: number;
    stats: { max_hp: number; max_mp: number };
    stamina?: { current: number; max: number };
  };
  army: {
    slots_cap: number;
    units: Array<{
      id: number;
      name: string;
      hp: number;
      status: string;
      stats: { max_hp: number };
    }>;
  };
  movement: { mode?: string } | null;
  encounter: unknown;
  paused_move?: { reason: string } | null;
  rest?: { full_at_seconds: number } | null;
  available_actions: string[];
  clock: { game_time_seconds: number };
  world?: { events: unknown[] };
}

/** The server snapshot: the source of truth the UI is checked against. */
export async function serverSnapshot(page: Page): Promise<SnapshotLite> {
  const res = await page.request.get('/api/worlds/dev/snapshot');
  expect(res.ok()).toBe(true);
  return (await res.json()) as SnapshotLite;
}

/**
 * Waits until the current walk ends (arrived, or a battle is on screen). A battle start is a separate
 * server event from the arrival, so a finished walk gets a few seconds to turn into a battle.
 */
export async function waitWalkEnd(page: Page): Promise<'battle' | 'arrived'> {
  const battle = battleRegion(page);
  await expect
    .poll(
      async () => {
        if (await battle.isVisible()) return 'battle';
        const snap = await serverSnapshot(page);
        // an encounter is announced a moment before its battle_started; keep waiting for it
        return snap.movement === null && snap.encounter === null ? 'arrived' : 'walking';
      },
      { timeout: 60_000, intervals: [300] },
    )
    .not.toBe('walking');
  const started = await battle.waitFor({ timeout: 6000 }).then(
    () => true,
    () => false,
  );
  return started ? 'battle' : 'arrived';
}

/**
 * Walks to the given points one after another until an encounter starts a battle. A walk is not
 * guaranteed to meet anything (the server rolls it); a finished walk without a battle is not an error.
 * Arrival is read from the server snapshot (`movement` is null again), not from the marker. A move the
 * server resumed on its own after the last battle (continue_after_battle) is waited out, not restarted.
 */
export async function moveUntilBattle(page: Page, points: Array<[number, number]>) {
  const battle = battleRegion(page);
  if (await battle.isVisible()) return;
  for (const [x, y] of points) {
    if ((await serverSnapshot(page)).movement === null) {
      const accepted = page.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().endsWith('/worlds/dev/actions'),
      );
      await moveTo(page, x, y);
      const res = await accepted;
      expect(res.status(), await res.text()).toBe(200);
    }
    if ((await waitWalkEnd(page)) === 'battle') return;
  }
  throw new Error(`no encounter after ${points.length} walks`);
}
