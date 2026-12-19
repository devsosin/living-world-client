import { speciesName } from './labels';
import type { BattleStartInfo } from './battle/types';
import type { WorldEvent } from './events';

type Of<K extends WorldEvent['kind']> = Extract<WorldEvent, { kind: K }>;

/**
 * Play-log rows. A battle is shown live in the battle view, so its events are folded into one row
 * (`battle`); everything else stays a plain `event` row. Display only: every number is the server's.
 */
export type LogRow =
  | { type: 'event'; key: number; event: WorldEvent }
  | {
      type: 'battle';
      /** `seq` of the first event of the battle. */
      key: number;
      battleId: number;
      /** The wild encounter right before the battle, when there was one. */
      encounter: WorldEvent | null;
      started: Of<'battle_started'>;
      /** Null while the fight is still on. */
      ended: Of<'battle_ended'> | null;
      /** Plain drop lines after the end (special ones stay their own rows). */
      loot: WorldEvent[];
    }
  /** Army growth of one battle or day, folded: XP, level-ups, bond changes. */
  | { type: 'growth'; key: number; events: GrowthEvent[] }
  /** One shop visit's consecutive trades, folded into a single line (CLT-109, D-079). */

  /** One daily settlement: `upkeep_settled` plus the morale and feed/starve bond changes it caused (CLT-50). */
  | { type: 'upkeep'; key: number; settled: Of<'upkeep_settled'>; events: UpkeepEvent[] }
  | { type: 'trade'; key: number; events: Of<'shop_traded'>[] };

export type GrowthEvent = Of<'unit_xp_gained'> | Of<'unit_level_up'> | Of<'bond_changed'>;

/** What a settlement folds in: morale changes for wages/food and the feed/starve bond changes. */
export type UpkeepEvent = Of<'unit_morale_changed'> | Of<'bond_changed'>;

const SETTLE_REASONS = new Set(['upkeep', 'unpaid', 'starved']);
const isUpkeepChild = (e: WorldEvent): e is UpkeepEvent =>
  (e.kind === 'unit_morale_changed' && SETTLE_REASONS.has(e.payload.reason)) ||
  (e.kind === 'bond_changed' && (e.payload.reason === 'fed' || e.payload.reason === 'starved'));

const isGrowth = (e: WorldEvent): e is GrowthEvent =>
  e.kind === 'unit_xp_gained' || e.kind === 'unit_level_up' || e.kind === 'bond_changed';

/**
 * Folds `encounter_started` + `battle_started` + `battle_ended` + the plain `item_gained` lines that
 * follow into one `battle` row per `battle_id`. `isSpecial` events (rare drops, NPC encounters)
 * stay their own rows, in place. A run of army growth events (one battle's or one day's settlement)
 * becomes one `growth` row; a run of one stays a plain line. Input is in `seq` order.
 */
export function groupLog(
  events: readonly WorldEvent[],
  isSpecial: (e: WorldEvent) => boolean = () => false,
): LogRow[] {
  const rows: LogRow[] = [];
  const open = new Map<number, Extract<LogRow, { type: 'battle' }>>();
  let collecting: Extract<LogRow, { type: 'battle' }> | null = null;
  let upkeep: Extract<LogRow, { type: 'upkeep' }> | null = null;
  let growth: Extract<LogRow, { type: 'growth' }> | null = null;
  let trade: Extract<LogRow, { type: 'trade' }> | null = null;
  for (const e of events) {
    if (e.kind === 'upkeep_settled') {
      rows.push((upkeep = { type: 'upkeep', key: e.seq, settled: e, events: [] }));
      collecting = null;
      growth = null;
      trade = null;
      continue;
    }
    if (upkeep && isUpkeepChild(e)) {
      upkeep.events.push(e);
      continue;
    }
    if (!isSpecial(e)) upkeep = null;
    if (e.kind === 'shop_traded') {
      if (!trade) rows.push((trade = { type: 'trade', key: e.seq, events: [] }));
      trade.events.push(e);
      collecting = null;
      growth = null;
      continue;
    }
    if (!isSpecial(e)) trade = null;
    if (e.kind === 'battle_started') {
      const prev = rows.at(-1);
      const encounter =
        prev?.type === 'event' && prev.event.kind === 'encounter_started' && !isSpecial(prev.event)
          ? prev.event
          : null;
      if (encounter) rows.pop();
      const row = {
        type: 'battle' as const,
        key: encounter?.seq ?? e.seq,
        battleId: e.payload.battle_id,
        encounter,
        started: e,
        ended: null,
        loot: [],
      };
      open.set(row.battleId, row);
      rows.push(row);
      collecting = null;
      growth = null;
      continue;
    }
    if (e.kind === 'battle_ended') {
      const row = open.get(e.payload.battle_id);
      if (row) {
        row.ended = e;
        collecting = row;
        continue;
      }
    }
    if (e.kind === 'item_gained' && collecting && !isSpecial(e)) {
      collecting.loot.push(e);
      continue;
    }
    if (isGrowth(e) && !isSpecial(e)) {
      if (!growth) rows.push((growth = { type: 'growth', key: e.seq, events: [] }));
      growth.events.push(e);
      continue;
    }
    // A special line (rare drop, signature skill) sits inside a run without ending it.
    if (!isSpecial(e)) {
      collecting = null;
      growth = null;
    }
    rows.push({ type: 'event', key: e.seq, event: e });
  }
  return rows.map((r) =>
    r.type === 'growth' && r.events.length === 1
      ? { type: 'event', key: r.key, event: r.events[0]! }
      : r,
  );
}

/** "늑대 3마리" per enemy kind, in start order; "적" when the species is unknown. */
export function enemySummary(start: BattleStartInfo): string {
  const counts = new Map<string, number>();
  for (const u of start.units) {
    if (u.side !== 'hostile') continue;
    const name = u.appearance?.species ? speciesName(u.appearance.species) : '적';
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  return [...counts].map(([name, n]) => `${name} ${n}마리`).join(', ') || '적';
}

/** The one-line summary of a finished or running battle: "늑대 3마리 격파 · 12틱 · 경험치 +45 · 전리품 2". */
export function battleSummaryText(row: Extract<LogRow, { type: 'battle' }>): string {
  const enemies = enemySummary(row.started.payload);
  const end = row.ended?.payload;
  if (!end) return `${enemies}와 전투 중`;
  const r = end.result;
  const verdict =
    r.type === 'victory'
      ? '격파'
      : r.type === 'defeat'
        ? '패배'
        : r.type === 'fled'
          ? '도주'
          : '무승부';
  const parts = [`${enemies} ${verdict}`, `${end.tick}틱`];
  const party = end.party;
  if (party) parts.push(`공동 전투 ${party.contributions.length}명`);
  if (r.type === 'victory') {
    // Joint battle: the totals are the whole party's; the line shows what this character received.
    const mine = party ? (party.my_reward ?? { experience: 0, gold: 0, drops: [] }) : r;
    if (mine.experience > 0) parts.push(`경험치 +${mine.experience}`);
    if (mine.gold > 0) parts.push(`골드 +${mine.gold}`);
    const drops = Math.max(mine.drops.length, row.loot.length);
    if (drops > 0) parts.push(`전리품 ${drops}`);
  }
  if (end.tamed.length > 0) parts.push(`포획 ${end.tamed.length}`);
  return parts.join(' · ');
}

/** "상점 거래: 구매 2 · 판매 3 · 골드 -120 G" — counts per trade event, gold is the sum of the server's changes. */
export function tradeSummaryText(events: readonly Of<'shop_traded'>[]): string {
  const buys = events.filter((e) => e.payload.kind === 'buy').length;
  const sells = events.length - buys;
  const gold = events.reduce((sum, e) => sum + e.payload.gold_change, 0);
  const parts: string[] = [];
  if (buys) parts.push(`구매 ${buys}`);
  if (sells) parts.push(`판매 ${sells}`);
  parts.push(`골드 ${gold > 0 ? '+' : ''}${gold} G`);
  return `상점 거래: ${parts.join(' · ')}`;
}

/** "부대 성장: 3명 레벨업 · 경험치 5명 · 유대 +2 ×5" (parts with nothing in them are left out). */
export function growthSummaryText(events: readonly GrowthEvent[]): string {
  const levelUps = new Set<number>();
  const xp = new Set<number>();
  const bond = new Set<number>();
  let bondSum = 0;
  for (const e of events) {
    if (e.kind === 'unit_level_up') levelUps.add(e.payload.unit_id);
    else if (e.kind === 'unit_xp_gained') {
      if (e.payload.amount > 0) xp.add(e.payload.unit_id);
    } else {
      bond.add(e.payload.unit_id);
      bondSum += e.payload.delta;
    }
  }
  const parts: string[] = [];
  if (levelUps.size) parts.push(`${levelUps.size}명 레벨업`);
  if (xp.size) parts.push(`경험치 ${xp.size}명`);
  if (bond.size) parts.push(`유대 ${bondSum > 0 ? '+' : ''}${bondSum} ×${bond.size}`);
  return `부대 성장: ${parts.join(' · ') || `${events.length}건`}`;
}

/** "일일 정산: 급여 120 G · 식량 6 · 체불 2명 · 굶음 1명 · 사기 +5 ×3 −15 ×2" (nothing-parts are left out). */
export function upkeepSummaryText(
  settled: Of<'upkeep_settled'>,
  events: readonly UpkeepEvent[],
): string {
  const p = settled.payload;
  const parts: string[] = [];
  if (p.wage_paid > 0) parts.push(`급여 ${p.wage_paid} G`);
  if (p.food_used > 0) parts.push(`식량 ${p.food_used}`);
  if (p.unpaid.length) parts.push(`체불 ${p.unpaid.length}명`);
  if (p.starving.length) parts.push(`굶음 ${p.starving.length}명`);
  const byDelta = new Map<number, number>();
  for (const e of events) {
    if (e.kind !== 'unit_morale_changed' || e.payload.delta === 0) continue;
    byDelta.set(e.payload.delta, (byDelta.get(e.payload.delta) ?? 0) + 1);
  }
  const moral = [...byDelta]
    .sort((a, b) => b[0] - a[0])
    .map(([d, n]) => `${d > 0 ? '+' : ''}${d} ×${n}`);
  if (moral.length) parts.push(`사기 ${moral.join(' ')}`);
  return `일일 정산: ${parts.join(' · ') || '변화 없음'}`;
}
