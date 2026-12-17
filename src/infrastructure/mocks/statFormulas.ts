import type { WeaponType } from '@/domain/items';

/**
 * design/33 "능력치와 식" (4 stats, hypotheses the server tunes). The server is the only authority
 * over attributes: these formulas exist only so the MOCK server answers like the contract (snapshot
 * attributes, `stat_allocated.changes`, `allocation_preview`). The client screens never use them.
 */

/** Stat totals by id (`str` `vit` `agi` `int`); a missing stat counts as 0. */
export type StatTotals = Readonly<Record<string, number>>;

const n = (s: StatTotals, id: string) => s[id] ?? 0;

/** Main attack stat by weapon family: sword = 힘, dagger/bow = (힘+민첩)÷2, staff = 지능×2÷3, none = 힘. */
export function mainAttackStat(s: StatTotals, weapon: WeaponType | null | undefined): number {
  switch (weapon) {
    case 'dagger':
    case 'bow':
      return Math.floor((n(s, 'str') + n(s, 'agi')) / 2);
    case 'staff':
      return Math.floor((n(s, 'int') * 2) / 3);
    default:
      return n(s, 'str');
  }
}

/** Stat-driven part of an attribute; `null` for attributes no stat formula covers. */
export function statPart(
  attribute: string,
  s: StatTotals,
  weapon?: WeaponType | null,
): number | null {
  const agi = n(s, 'agi');
  switch (attribute) {
    case 'max_hp':
      return 20 + 6 * n(s, 'vit');
    case 'max_mp':
      return 6 + 3 * n(s, 'int');
    case 'attack':
      return 2 + mainAttackStat(s, weapon);
    case 'defense':
      return Math.floor((n(s, 'str') + n(s, 'vit')) / 3);
    case 'accuracy':
      return 2 + agi;
    case 'evasion':
      return agi;
    case 'stamina_max':
      return 60 + 5 * n(s, 'vit');
    case 'move_speed':
      return 100 + Math.floor((25 * agi) / (agi + 25));
    case 'attack_speed':
      return 100 + Math.floor((20 * agi) / (agi + 40));
    case 'crit_chance':
      // 1/100 %p like the server: 1970 = 19.7%.
      return agi > 6 ? Math.floor((4000 * (agi - 6)) / (agi - 6 + 60)) : 0;
    default:
      return null;
  }
}

/** Attributes with a hard cap (design/33 계산 순서 5). Values above it are cut. */
export const ATTRIBUTE_CAPS: Readonly<Record<string, number>> = {
  attack_speed: 125,
  move_speed: 125,
  crit_chance: 4500,
};
