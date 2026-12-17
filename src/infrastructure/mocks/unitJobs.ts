import type { Counter, Unit, UnitJob } from '@/domain/army';
import { withObject } from './narration';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Mock job line (the server's table is its own): tier 1 → 2 needs level, wins, service, line count and morale; no gold (D-147). */
const MOCK_LINE: { id: string; name: string; minLevel: number }[] = [
  { id: 'sword_1', name: '검사', minLevel: 0 },
  { id: 'sword_2', name: '기사', minLevel: 100 },
];
const NEED = { wins: 150, service_days: 20, line_count: 1500, morale: 60 };

/** Service counters the mock keeps per unit (the server's `unit.service`); absent = all zero. */
export interface MockService {
  battles_won: number;
  service_days: number;
  line_count: number;
  lapse: boolean;
}
const SERVICE = new WeakMap<Unit, MockService>();

/** Dev/test shortcut: sets a unit's service counters. */
export function setUnitService(unit: Unit, service: Partial<MockService>): void {
  SERVICE.set(unit, { battles_won: 0, service_days: 0, line_count: 0, lapse: false, ...service });
}

const counter = (current: number, required: number): Counter => ({ current, required });

/** The unit's `job` as the server would show it now: the next step with progress and a verdict (first unmet condition). */
export function jobOf(unit: Unit): UnitJob | undefined {
  const at = MOCK_LINE.findIndex((j) => j.id === unit.job_id);
  const here = MOCK_LINE[at];
  if (!here) return undefined;
  const next = MOCK_LINE[at + 1];
  const base: UnitJob = {
    id: here.id,
    line: 'sword',
    tier: at + 1,
    name: here.name,
    max_tier: MOCK_LINE.length,
  };
  if (!next) return base;
  const svc = SERVICE.get(unit) ?? { battles_won: 0, service_days: 0, line_count: 0, lapse: false };
  const progress = {
    level: counter(unit.level ?? 1, next.minLevel),
    wins: counter(svc.battles_won, NEED.wins),
    service_days: counter(svc.service_days, NEED.service_days),
    line_count: counter(svc.line_count, NEED.line_count),
    morale: counter(unit.morale ?? 0, NEED.morale),
    lapse_free: !svc.lapse,
  };
  const blocked =
    progress.level.current < progress.level.required
      ? 'level_too_low'
      : progress.wins.current < progress.wins.required
        ? 'not_enough_wins'
        : progress.service_days.current < progress.service_days.required
          ? 'not_enough_service'
          : progress.line_count.current < progress.line_count.required
            ? 'line_count_too_low'
            : progress.morale.current < progress.morale.required
              ? 'morale_too_low'
              : !progress.lapse_free
                ? 'recent_lapse'
                : undefined;
  return {
    ...base,
    next: {
      job_id: next.id,
      name: next.name,
      min_level: next.minLevel,
      progress,
      can_promote: blocked === undefined,
      ...(blocked ? { blocked_reason: blocked } : {}),
    },
  };
}

/** Gives a unit the first job of the mock line. */
export function withJob(unit: Unit): Unit {
  unit.job_id = 'sword_1';
  unit.job = jobOf(unit);
  return unit;
}

/** Refreshes every unit's `job` (level, service and morale change the verdict). */
export function refreshJobs(state: WorldState): void {
  for (const u of state.units) if (u.job_id) u.job = jobOf(u);
}

/** `promote_unit` is offered while a unit can be promoted, outside battle and dungeons. */
export function promoteActions(state: WorldState): 'promote_unit'[] {
  if (state.encounter || state.p2.dungeon) return [];
  return state.units.some((u) => jobOf(u)?.next?.can_promote) ? ['promote_unit'] : [];
}

const UNMET_TEXT: Record<string, string> = {
  not_enough_wins: '승급에는 승전 참가가 더 필요하다.',
  not_enough_service: '승급에는 복무 일수가 더 필요하다.',
  line_count_too_low: '승급에는 주특기 횟수가 더 필요하다.',
  morale_too_low: '승급에는 사기가 더 필요하다.',
  recent_lapse: '최근 이탈 위기가 있어 승급할 수 없다.',
  needs_boss_fight: '승급에는 보스전 참가가 필요하다.',
};

/** `promote_unit`: refusals in the server's order, then the job moves (no gold). */
export function promoteUnit({ state }: Ctx, targetId: string | undefined): MockResponse {
  const unit = state.units.find((u) => String(u.id) === targetId);
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대에 그런 유닛이 없다.');
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if (state.p2.dungeon) return reject(state, 'INVALID_ACTION', '던전 안에서는 승급할 수 없다.');
  const job = jobOf(unit);
  if (!job?.next) return reject(state, 'INVALID_ACTION', '더 승급할 직업이 없다.');
  const why = job.next.blocked_reason;
  if (why === 'level_too_low') return reject(state, 'LEVEL_TOO_LOW', '유닛 레벨이 모자란다.');
  if (why) {
    return reject(state, 'PROMOTE_CONDITION_UNMET', UNMET_TEXT[why] ?? '승급 조건이 모자란다.');
  }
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
        gold_spent: 0,
        changes: [],
      },
    },
    `${withObject(unit.name)} ${from}에서 ${job.next.name}(으)로 승급했다.`,
  );
  return accept(state, null, 0);
}
