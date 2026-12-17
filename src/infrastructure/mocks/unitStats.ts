import type { Unit, UnitRarity, UnitStatEntry } from '@/domain/army';
import { baseStatLabel } from '@/domain/labels';
import { withObject } from './narration';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

const STATS = ['str', 'vit', 'agi', 'int'] as const;
/** Mock rarity cap per stat as a share of the base (the server's table is its own). */
const CAP_BONUS: Record<string, number> = { common: 12, rare: 20, epic: 28, legendary: 40 };

/** Mock stand-in for the server's stat sheet: totals, makeup, rarity cap and unspent points of a unit. */
export function withUnitSheet(
  unit: Unit,
  rarity: UnitRarity,
  base: Record<string, number>,
  unspent: number,
): Unit {
  const growth_milli = { str: 500, vit: 700, agi: 300, int: 100 };
  const allocated = { str: 0, vit: 0, agi: 0, int: 0 };
  unit.rarity = rarity;
  unit.base_stats = base;
  unit.growth_milli = growth_milli;
  unit.allocated = allocated;
  unit.unspent_points = unspent;
  unit.level = unit.level ?? 5;
  refreshEntries(unit);
  return unit;
}

function refreshEntries(unit: Unit): void {
  const level = unit.level ?? 1;
  unit.stat_entries = STATS.map((id): UnitStatEntry => {
    const base = unit.base_stats?.[id] ?? 0;
    const growth = Math.floor(((unit.growth_milli?.[id] ?? 0) * (level - 1)) / 1000);
    const allocated = unit.allocated?.[id] ?? 0;
    const cap = base + (CAP_BONUS[unit.rarity ?? 'common'] ?? 12);
    const total = base + growth + allocated;
    return { id, total, base, growth, allocated, cap, capped: total >= cap };
  });
}

/** `allocate_unit_stat` is offered while some unit has points and a stat below its cap, outside battle and dungeons. */
export function unitStatActions(state: WorldState): 'allocate_unit_stat'[] {
  if (state.encounter || state.p2.dungeon) return [];
  return state.units.some(
    (u) => (u.unspent_points ?? 0) > 0 && u.stat_entries?.some((s) => !s.capped),
  )
    ? ['allocate_unit_stat']
    : [];
}

/** `allocate_unit_stat`: one point of one unit, instant and final; refusals follow the server's order. */
export function allocateUnitStat(
  { state }: Ctx,
  targetId: string | undefined,
  choiceId: string | undefined,
): MockResponse {
  const unit = state.units.find((u) => String(u.id) === targetId);
  if (!unit?.stat_entries) return reject(state, 'TARGET_NOT_FOUND', '스탯이 있는 부대원이 아니다.');
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if (state.p2.dungeon) return reject(state, 'INVALID_ACTION', '던전 안에서는 올릴 수 없다.');
  const entry = unit.stat_entries.find((s) => s.id === choiceId);
  if (!entry) return reject(state, 'TARGET_NOT_FOUND', '그런 스탯은 없다.');
  if ((unit.unspent_points ?? 0) < 1) {
    return reject(state, 'NO_UNSPENT_POINTS', '배분할 스탯 포인트가 모자라다');
  }
  if (entry.capped) return reject(state, 'INVALID_ACTION', '이 스탯은 희귀도 상한에 닿았다');
  const before = { ...unit.stats };
  unit.allocated![entry.id] = (unit.allocated![entry.id] ?? 0) + 1;
  unit.unspent_points = (unit.unspent_points ?? 0) - 1;
  if (entry.id === 'vit') {
    unit.stats.max_hp += 6;
    unit.hp += 6;
  }
  if (entry.id === 'str') unit.stats.attack += 1;
  refreshEntries(unit);
  const changes = (Object.keys(before) as (keyof typeof before)[])
    .filter((k) => before[k] !== unit.stats[k])
    .map((k) => ({ id: k, before: before[k], after: unit.stats[k] }));
  confirm(
    state,
    {
      kind: 'unit_stat_allocated',
      payload: {
        unit_id: unit.id,
        stat: entry.id,
        unspent_points: unit.unspent_points,
        changes,
      },
    },
    `${withObject(unit.name)} ${baseStatLabel(entry.id)} +1. 되돌릴 수 없다.`,
  );
  return accept(state, null, 0);
}
