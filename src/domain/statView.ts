import type { Character } from './character';
import { formatCount } from './numberFormat';
import {
  baseStatLabel,
  itemLabel,
  partSourceLabel,
  skillName,
  statLabel,
  weaponTypeLabel,
} from './labels';
import type { Catalog, WeaponType } from './items';
import type { WorldSnapshot } from './snapshot';
import type { AttributePart, StatEntry } from './stats';

/** Weapon family of the equipped weapon (the attack formula's main stat depends on it). */
export function equippedWeaponType(
  c: Pick<Character, 'equipment'>,
  catalog: Catalog | undefined,
): WeaponType | null {
  const id = c.equipment?.weapon;
  return (id && catalog?.items.find((i) => i.id === id)?.weapon_type) || null;
}

/** Which base stat an attribute (or a skill requirement) is attributed to: the hint for "what to raise". */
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

/** Attributes shown as a percent (the rest are plain points). */
const PERCENT = new Set(['move_speed', 'attack_speed']);

/** `crit_chance` arrives in 1/100 percent points (1970 = 19.7%). */
const HUNDREDTHS = new Set(['crit_chance']);

/** Attributes the ability screen lists; ids the client does not know are ignored. */
export const KNOWN_ATTRIBUTES: readonly string[] = [
  'max_hp',
  'max_mp',
  'attack',
  'defense',
  'accuracy',
  'evasion',
  'crit_chance',
  'move_speed',
  'attack_speed',
];

/** Keeps only the attributes the screen knows how to write; the server may add ids later. */
export const knownAttributes = <T extends { id: string }>(list: readonly T[]): T[] =>
  list.filter((a) => KNOWN_ATTRIBUTES.includes(a.id));

/** "1,234", "125%" or "19.7%" (crit: 1/100 %p, one decimal, a whole number drops it). */
export function attributeText(id: string, value: number): string {
  if (HUNDREDTHS.has(id)) {
    const pct = Math.round(value / 10) / 10;
    return `${Number.isInteger(pct) ? formatCount(pct) : pct.toFixed(1)}%`;
  }
  const shown = Number.isInteger(value) ? formatCount(value) : value.toFixed(1);
  return PERCENT.has(id) ? `${shown}%` : shown;
}

/** Signed part value in the unit of its attribute: "+14", "+3%", "+19.7%". */
export function partValueText(attributeId: string, value: number): string {
  const body = attributeText(attributeId, Math.abs(value));
  return `${value < 0 ? '-' : '+'}${body}`;
}

/** "치명타 확률 19.7% → 20.1% (+0.4%)" for each attribute that moved, in the server's order, unknown ids left out. */
export function changeLines(
  changes: readonly { id: string; before: number; after: number }[] | undefined,
): { id: string; text: string }[] {
  return knownAttributes(changes ?? [])
    .filter((a) => a.after !== a.before)
    .map((a) => ({
      id: a.id,
      text: `${statLabel(a.id)} ${attributeText(a.id, a.before)} → ${attributeText(a.id, a.after)} (${partValueText(a.id, Math.round((a.after - a.before) * 10) / 10)})`,
    }));
}

export const PASSIVES: Record<string, string> = {
  walking: '걷기',
  toughness: '맷집',
  weapon_sword: '검 숙련',
  weapon_staff: '지팡이 숙련',
  weapon_dagger: '단검 숙련',
  weapon_bow: '활 숙련',
  gathering: '채집',
  crafting: '제작',
};

/** One line of an attribute's breakdown: "힘 기본식 +14", "장비 낡은 검 +2", "단련 맷집 +20". */
export function partLabel(part: AttributePart, catalog: Catalog | undefined): string {
  switch (part.source) {
    case 'stat':
      // Speeds start from a flat 100% (`ref: "base"`), not from a stat.
      return part.ref === 'base' ? '기본' : `${baseStatLabel(part.ref)} 기본식`;
    case 'gear':
      return `장비 ${itemLabel(catalog, part.ref)}`;
    case 'skill':
      return `스킬 ${skillName(part.ref)}`;
    case 'passive':
      return `단련 ${Object.hasOwn(PASSIVES, part.ref) ? PASSIVES[part.ref] : '활동'}`;
    case 'mastery': {
      const weapon = part.ref.replace(/^weapon_/, '');
      return `${weaponTypeLabel(weapon)} 숙련`;
    }
    default:
      return partSourceLabel(part.source);
  }
}

/** Parts that add something, in the server's order (a 0 part tells nothing). */
export const visibleParts = (parts: readonly AttributePart[]) => parts.filter((p) => p.value !== 0);

/** "직업 6 · 성장 +6 · 배분 +2 · 수련 +1": the stat's makeup, zero extras left out. */
export function statComposition(s: StatEntry): string {
  const bits = [`직업 ${formatCount(s.base)}`, `성장 +${formatCount(s.growth)}`];
  if (s.allocated > 0) bits.push(`배분 +${formatCount(s.allocated)}`);
  if (s.trained > 0) bits.push(`수련 +${formatCount(s.trained)}`);
  return bits.join(' · ');
}

/** Why allocating is not possible right now; `null` when it is (or when there is nothing to spend). */
export function allocationBlock(
  s: Pick<WorldSnapshot, 'encounter' | 'available_actions' | 'character'>,
): string | null {
  if ((s.character.unspent_points ?? 0) < 1) return null;
  if (s.encounter) return '전투 중에는 스탯을 올릴 수 없습니다.';
  if (!s.available_actions.includes('allocate_stat')) return '지금은 스탯을 올릴 수 없습니다.';
  return null;
}

/** "+30 포인트" when one `stat_points_gained` event covered several levels (2 or more points), else `null`. */
export function pointsJumpText(points: number | undefined): string | null {
  if (points === undefined || points < 2) return null;
  return `한 번에 +${formatCount(points)}`;
}
