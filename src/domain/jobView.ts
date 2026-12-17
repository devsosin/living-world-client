import type { Counter, PromoteProgress, Unit, UnitJob } from './army';
import { formatCount } from './numberFormat';

/** One promotion condition as a row: a bar when it counts toward a number, a yes/no when it does not. */
export interface ConditionRow {
  id: 'level' | 'wins' | 'service_days' | 'line_count' | 'morale' | 'lapse_free' | 'boss_fights';
  label: string;
  met: boolean;
  /** Absent for a yes/no condition. */
  current?: number;
  required?: number;
  /** 0..1 fill of the bar; absent for a yes/no condition. */
  ratio?: number;
  /** "96 / 150" or "이탈 없음" / "최근 이탈 있음". */
  text: string;
}

export interface PromotionView {
  toName: string;
  minLevel: number;
  /** The server's verdict: the button may be pressed now. */
  canPromote: boolean;
  /** Korean reason when it cannot; `null` when it can. */
  reason: string | null;
  /** Conditions in screen order; empty when the server sent no progress (older servers). */
  conditions: ConditionRow[];
}

export interface JobView {
  name: string;
  /** "1단계 / 최대 3단계" */
  tierText: string;
  tier: number;
  maxTier: number;
  /** `null` at the line's end or the rarity cap: nothing to promote to. */
  promotion: PromotionView | null;
}

/** What the line's specialty counter counts (`job.line`): sword hits, shield hits taken, scout dodges, magic MP skills. */
export function lineSpecialtyLabel(line: string): string {
  switch (line) {
    case 'sword':
      return '검 근접 적중';
    case 'shield':
      return '방패 피격';
    case 'scout':
      return '척후 회피';
    case 'magic':
      return '마법 스킬 사용';
    default:
      return '주특기';
  }
}

/** Word for the server's `blocked_reason`; unknown values fall back to a generic line. */
export function promoteBlockText(
  reason: string | undefined,
  next: { min_level: number; progress?: PromoteProgress },
): string | null {
  const p = next.progress;
  const need = (c: Counter | undefined) => (c ? formatCount(c.required) : '');
  switch (reason) {
    case undefined:
      return null;
    case 'level_too_low':
      return `레벨 ${formatCount(next.min_level)}부터 승급할 수 있어요`;
    case 'not_enough_wins':
      return `승전이 모자라요${p ? ` (${need(p.wins)}회 필요)` : ''}`;
    case 'not_enough_service':
      return `복무 일수가 모자라요${p ? ` (${need(p.service_days)}일 필요)` : ''}`;
    case 'line_count_too_low':
      return `주특기 횟수가 모자라요${p ? ` (${need(p.line_count)}회 필요)` : ''}`;
    case 'morale_too_low':
      return `사기가 낮아요${p ? ` (${need(p.morale)} 이상 필요)` : ''}`;
    case 'recent_lapse':
      return '최근에 이탈 위기가 있었어요. 시간이 지나야 해요';
    case 'needs_boss_fight':
      return '마지막 단계는 보스전에 함께 나서야 해요';
    default:
      return '지금은 승급할 수 없어요';
  }
}

function bar(id: ConditionRow['id'], label: string, c: Counter, unit: string): ConditionRow {
  const ratio = c.required > 0 ? Math.min(1, Math.max(0, c.current / c.required)) : 1;
  return {
    id,
    label,
    met: c.current >= c.required,
    current: c.current,
    required: c.required,
    ratio,
    text: `${formatCount(c.current)} / ${formatCount(c.required)}${unit}`,
  };
}

/** The condition rows of `job.next.progress`, in the order the player thinks of them. Nothing is computed beyond the fill. */
export function conditionRows(line: string, p: PromoteProgress | undefined): ConditionRow[] {
  if (!p) return [];
  const rows: ConditionRow[] = [
    bar('level', '레벨', p.level, ''),
    bar('wins', '승전', p.wins, '회'),
    bar('service_days', '복무 일수', p.service_days, '일'),
    bar('line_count', lineSpecialtyLabel(line), p.line_count, '회'),
    bar('morale', '사기', p.morale, ''),
    {
      id: 'lapse_free',
      label: '최근 이탈',
      met: p.lapse_free,
      text: p.lapse_free ? '없음' : '최근 이탈 있음',
    },
  ];
  if (p.boss_fights) rows.push(bar('boss_fights', '보스전 참가', p.boss_fights, '회'));
  return rows;
}

/** `null` for a unit without a job (nothing is guessed). */
export function jobView(unit: Pick<Unit, 'job'>): JobView | null {
  const job: UnitJob | undefined = unit.job;
  if (!job) return null;
  const n = job.next;
  return {
    name: job.name,
    tier: job.tier,
    maxTier: job.max_tier,
    tierText: `${job.tier}단계 / 최대 ${job.max_tier}단계`,
    promotion: n
      ? {
          toName: n.name,
          minLevel: n.min_level,
          canPromote: n.can_promote,
          reason: n.can_promote ? null : promoteBlockText(n.blocked_reason ?? 'unknown', n),
          conditions: conditionRows(job.line, n.progress),
        }
      : null,
  };
}
