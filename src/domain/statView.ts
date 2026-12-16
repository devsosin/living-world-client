import type { Character } from './character';
import { formatCount } from './numberFormat';
import { baseStatLabel, itemLabel, partSourceLabel, skillName, weaponTypeLabel } from './labels';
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

/** Attributes shown as a percent (the rest are plain points). */
const PERCENT = new Set(['crit_chance', 'move_speed', 'attack_speed']);

/** "1,234" or "125%" (a fraction keeps one decimal, e.g. crit 9.2%). */
export function attributeText(id: string, value: number): string {
  const shown = Number.isInteger(value) ? formatCount(value) : value.toFixed(1);
  return PERCENT.has(id) ? `${shown}%` : shown;
}

/** Signed part value in the unit of its attribute: "+14", "+3%". */
export function partValueText(attributeId: string, value: number): string {
  const body = attributeText(attributeId, Math.abs(value));
  return `${value < 0 ? '-' : '+'}${body}`;
}

const PASSIVES: Record<string, string> = {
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
      return `${baseStatLabel(part.ref)} 기본식`;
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

/** Presets of the bulk allocation; "전부" is the last chip. Presets above the unspent points are left out. */
export function allocationPresets(unspent: number): { label: string; amount: number }[] {
  const presets = [1, 10, 100]
    .filter((n) => n < unspent)
    .map((n) => ({ label: `+${n}`, amount: n }));
  return [...presets, { label: `전부 (${formatCount(unspent)})`, amount: unspent }];
}

/** Keeps a typed amount a whole number from 1 up to the unspent points; empty or junk → 1. */
export function clampAmount(raw: number, unspent: number): number {
  if (!Number.isFinite(raw)) return Math.min(1, unspent);
  return Math.max(Math.min(1, unspent), Math.min(unspent, Math.trunc(raw)));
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

/** Level-up line: "레벨 4 → 34 (+30)" when one event covered several levels, else `null`. */
export function levelJumpText(from: number | undefined, to: number | undefined): string | null {
  if (from === undefined || to === undefined || to - from < 2) return null;
  return `레벨 ${formatCount(from)} → ${formatCount(to)} (+${formatCount(to - from)})`;
}
