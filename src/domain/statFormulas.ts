import type { WeaponType } from './items';

/**
 * design/33 "능력치와 식" (4 stats, v0.4, hypotheses the server tunes). The server is the only
 * authority over attributes; these formulas only (1) let the mock server answer like the contract
 * and (2) estimate the effect of an allocation for the confirm step ("예상"). After the server
 * confirms, the snapshot value is what the screen shows.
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
      return agi > 6 ? Math.round((400 * (agi - 6)) / (agi - 6 + 60)) / 10 : 0;
    default:
      return null;
  }
}

/** Attributes with a hard cap (design/33 계산 순서 5). Values above it are cut. */
export const ATTRIBUTE_CAPS: Readonly<Record<string, number>> = {
  attack_speed: 125,
  move_speed: 125,
  crit_chance: 45,
};

/** Which main stat an attribute is attributed to in the breakdown list. */
export function mainStatOf(attribute: string, weapon?: WeaponType | null): string {
  switch (attribute) {
    case 'max_hp':
    case 'stamina_max':
      return 'vit';
    case 'max_mp':
      return 'int';
    case 'defense':
      return 'vit';
    case 'accuracy':
    case 'evasion':
    case 'move_speed':
    case 'attack_speed':
    case 'crit_chance':
      return 'agi';
    default:
      return weapon === 'staff' ? 'int' : weapon === 'dagger' || weapon === 'bow' ? 'agi' : 'str';
  }
}
