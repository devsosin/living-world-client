import type { ActionId } from './actions';
import type { Unit, UnitRarity, UnitStatEntry } from './army';
import { formatCount } from './numberFormat';

/** Display names of the unit rarities (design/33 D-131). Names and colours are still the owner's call (open-questions 182). */
const RARITY_NAMES: Record<string, string> = {
  common: '일반',
  rare: '희귀',
  epic: '영웅',
  legendary: '전설',
};

export const unitRarityLabel = (r: UnitRarity | undefined): string =>
  r !== undefined && Object.hasOwn(RARITY_NAMES, r) ? RARITY_NAMES[r]! : '일반';

/** "직업 5 · 성장 +7 · 배분 +2": the makeup of one unit stat, a zero allocation left out. */
export function unitStatComposition(s: UnitStatEntry): string {
  const bits = [`기본 ${formatCount(s.base)}`, `성장 +${formatCount(s.growth)}`];
  if (s.allocated > 0) bits.push(`배분 +${formatCount(s.allocated)}`);
  return bits.join(' · ');
}

export interface UnitSheetView {
  rarity?: UnitRarity;
  rarityLabel: string;
  unspent: number;
  stats: (UnitStatEntry & { composition: string })[];
}

/** `null` for a unit without a stat sheet (nothing is guessed). */
export function unitSheetView(unit: Unit): UnitSheetView | null {
  if (!unit.stat_entries || unit.stat_entries.length === 0) return null;
  return {
    rarity: unit.rarity,
    rarityLabel: unitRarityLabel(unit.rarity),
    unspent: unit.unspent_points ?? 0,
    stats: unit.stat_entries.map((s) => ({ ...s, composition: unitStatComposition(s) })),
  };
}

/**
 * Why a unit's point cannot be spent right now; `null` when it can (or nothing to spend). The
 * server's `available_actions` decides; only the wording of the common case (a battle) is local.
 */
export function unitAllocationBlock(
  ctx: { inBattle: boolean; offered: readonly ActionId[] },
  unit: Unit,
): string | null {
  if ((unit.unspent_points ?? 0) < 1) return null;
  if (ctx.inBattle) return '전투 중에는 스탯을 올릴 수 없습니다.';
  if (!ctx.offered.includes('allocate_unit_stat')) return '지금은 스탯을 올릴 수 없습니다.';
  return null;
}
