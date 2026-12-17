import type { Unit, UnitJob } from '@/domain/army';
import { withObject } from './narration';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Mock job line (the server's table is its own): tier 1 → 2 at Lv 100 for 600 G, then it ends. */
const MOCK_LINE: { id: string; name: string; minLevel: number; cost: number }[] = [
  { id: 'sword_1', name: '검사', minLevel: 0, cost: 0 },
  { id: 'sword_2', name: '기사', minLevel: 100, cost: 600 },
];

const GOLD_BLOCK = 'not_enough_gold';

/** The unit's `job` as the server would show it now: the next step with its verdict (level first, then gold). */
export function jobOf(unit: Unit, gold: number): UnitJob | undefined {
  const at = MOCK_LINE.findIndex((j) => j.id === unit.job_id);
  const here = MOCK_LINE[at];
  if (!here) return undefined;
  const next = MOCK_LINE[at + 1];
  const tooLow = next ? (unit.level ?? 1) < next.minLevel : false;
  const poor = next ? gold < next.cost : false;
  return {
    id: here.id,
    line: 'sword',
    tier: at + 1,
    name: here.name,
    max_tier: MOCK_LINE.length,
    ...(next
      ? {
          next: {
            job_id: next.id,
            name: next.name,
            min_level: next.minLevel,
            cost: next.cost,
            can_promote: !tooLow && !poor,
            ...(tooLow
              ? { blocked_reason: 'level_too_low' as const }
              : poor
                ? { blocked_reason: GOLD_BLOCK as typeof GOLD_BLOCK }
                : {}),
          },
        }
      : {}),
  };
}

/** Gives a unit the first job of the mock line. */
export function withJob(unit: Unit, gold: number): Unit {
  unit.job_id = 'sword_1';
  unit.job = jobOf(unit, gold);
  return unit;
}

/** Refreshes every unit's `job` (gold and level change the verdict). */
export function refreshJobs(state: WorldState): void {
  for (const u of state.units) if (u.job_id) u.job = jobOf(u, state.character.gold);
}

/** `promote_unit` is offered while a unit can be promoted, outside battle and dungeons. */
export function promoteActions(state: WorldState): 'promote_unit'[] {
  if (state.encounter || state.p2.dungeon) return [];
  return state.units.some((u) => jobOf(u, state.character.gold)?.next?.can_promote)
    ? ['promote_unit']
    : [];
}

/** `promote_unit`: refusals in the server's order, then the job moves and the gold is paid. */
export function promoteUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const unit = state.units.find((u) => String(u.id) === targetId);
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대에 그런 유닛이 없다.');
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if (state.p2.dungeon) return reject(state, 'INVALID_ACTION', '던전 안에서는 승급할 수 없다.');
  const job = jobOf(unit, state.character.gold);
  if (!job?.next) return reject(state, 'INVALID_ACTION', '더 승급할 직업이 없다.');
  if (job.next.blocked_reason === 'level_too_low') {
    return reject(state, 'LEVEL_TOO_LOW', '유닛 레벨이 모자란다.');
  }
  if (job.next.blocked_reason === GOLD_BLOCK) {
    return reject(state, 'NOT_ENOUGH_GOLD', '승급 비용이 모자란다.');
  }
  state.character.gold -= job.next.cost;
  const from = job.name;
  unit.job_id = job.next.job_id;
  refreshJobs(state);
  confirm(
    state,
    {
      kind: 'unit_promoted',
      payload: {
        unit_id: unit.id,
        from_job: job.id,
        to_job: job.next.job_id,
        gold_spent: job.next.cost,
        changes: [],
      },
    },
    `${withObject(unit.name)} ${from}에서 ${job.next.name}(으)로 승급했다. 비용 ${job.next.cost} 금화.`,
  );
  return accept(state, null, 0);
}
