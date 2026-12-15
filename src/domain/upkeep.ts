import type { Army, Unit, UpkeepPreview } from './army';

/** Morale bands of design/24: what the number means for battle. Display only; the server applies it. */
export type MoraleTier = 'steady' | 'shaken' | 'low' | 'critical';

export interface MoraleView {
  /** Clamped 0..100. */
  value: number;
  tier: MoraleTier;
  label: string;
  /** Battle effect in words. */
  effect: string;
}

/** The sitting-out line: below it the unit does not fight and may desert (at 0). */
export const MORALE_SIT_OUT_BELOW = 20;

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** `null` when the server sent no morale (old responses). */
export function moraleView(unit: Pick<Unit, 'morale'>): MoraleView | null {
  if (unit.morale === undefined) return null;
  const value = clamp(unit.morale);
  if (value >= 70) return { value, tier: 'steady', label: '안정', effect: '전투 능력 100%' };
  if (value >= 40) return { value, tier: 'shaken', label: '동요', effect: '전투 능력 90%' };
  if (value >= MORALE_SIT_OUT_BELOW)
    return { value, tier: 'low', label: '불안', effect: '전투 능력 75%' };
  return {
    value,
    tier: 'critical',
    label: '이탈 위험',
    effect: value === 0 ? '곧 이탈합니다' : '전투에 나서지 않습니다',
  };
}

/** Why a unit is or is not in the next battle, in the server's order: injured, sitting out, ready. */
export function unitReadiness(unit: Unit): 'ready' | 'injured' | 'sitting_out' {
  if (unit.status === 'injured') return 'injured';
  if (unit.morale !== undefined && unit.morale < MORALE_SIT_OUT_BELOW) return 'sitting_out';
  return 'ready';
}

/** Units at risk of desertion (sitting out for morale), in army order. */
export function desertionRisks(army: Army): Unit[] {
  return army.units.filter((u) => u.morale !== undefined && u.morale < MORALE_SIT_OUT_BELOW);
}

export interface UpkeepLine {
  key: 'wage' | 'food';
  label: string;
  needed: number;
  have: number;
  /** What is missing (the server's `shortfall`); 0 when covered. */
  missing: number;
}

export interface UpkeepView {
  lines: UpkeepLine[];
  /** True when the server reports a shortfall: morale will fall at the next settlement. */
  short: boolean;
}

/** "다음 정산 예상": needs vs holdings. The shortfall is the server's, never recomputed. */
export function upkeepView(p: UpkeepPreview): UpkeepView {
  const lines: UpkeepLine[] = [
    {
      key: 'wage',
      label: '급여',
      needed: p.wage_total,
      have: p.gold,
      missing: p.shortfall?.wage ?? 0,
    },
    {
      key: 'food',
      label: '식량',
      needed: p.food_needed,
      have: p.food,
      missing: p.shortfall?.food ?? 0,
    },
  ];
  return { lines, short: lines.some((l) => l.missing > 0) };
}
