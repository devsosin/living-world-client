import type { Unit, UnitJob } from './army';
import { formatCount } from './numberFormat';
import type { RarityOdds } from './places';
import { unitRarityLabel } from './unitStatView';

export interface PromotionView {
  toName: string;
  minLevel: number;
  cost: number;
  /** The server's verdict: the button may be pressed now. */
  canPromote: boolean;
  /** Korean reason when it cannot; `null` when it can. */
  reason: string | null;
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

/** Word for the server's `blocked_reason`; unknown values fall back to a generic line. */
export function promoteBlockText(
  reason: string | undefined,
  next: { min_level: number; cost: number },
): string | null {
  switch (reason) {
    case undefined:
      return null;
    case 'level_too_low':
      return `레벨 ${formatCount(next.min_level)}부터 승급할 수 있어요`;
    case 'not_enough_gold':
      return `골드가 모자라요 (${formatCount(next.cost)} G 필요)`;
    default:
      return '지금은 승급할 수 없어요';
  }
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
          cost: n.cost,
          canPromote: n.can_promote,
          reason: n.can_promote ? null : promoteBlockText(n.blocked_reason ?? 'unknown', n),
        }
      : null,
  };
}

/** "일반 75% · 희귀 20% · 영웅 4.5% · 전설 0.5%": permille to percent, a whole percent drops the decimal. */
export function oddsText(o: RarityOdds): string {
  const pct = o.permille / 10;
  return `${unitRarityLabel(o.rarity)} ${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
}
