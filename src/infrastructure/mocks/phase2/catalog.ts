import type { ItemDef, WeaponType } from '@/domain/items';
import type { Job } from '@/domain/character';
import type { SkillDef, UnitSkillDef } from '@/domain/skills';
import type { Stats } from '@/domain/stats';

const bonus = (b: Partial<Stats>): Stats => ({
  max_hp: 0,
  max_mp: 0,
  attack: 0,
  defense: 0,
  accuracy: 0,
  evasion: 0,
  ...b,
});

/** Items the mock server knows (names/numbers are design hypotheses; see server fixtures `catalog.json`). */
export const MOCK_ITEMS: ItemDef[] = [
  { id: 'health_potion', name: '체력 물약', kind: 'consumable', value: 30, usable: true },
  { id: 'healing_herb', name: '치유 약초', kind: 'consumable', value: 10, usable: true },
  { id: 'wolf_pelt', name: '늑대 가죽', kind: 'material', value: 8 },
  { id: 'bone', name: '뼈', kind: 'material', value: 2 },
  {
    id: 'worn_sword',
    name: '낡은 검',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'sword',
    rarity: 'common',
    required_level: 1,
    bonus: bonus({ attack: 2 }),
    value: 20,
  },
  {
    id: 'apprentice_staff',
    name: '견습 지팡이',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'staff',
    rarity: 'common',
    required_level: 1,
    bonus: bonus({ attack: 1, max_mp: 8 }),
    value: 20,
  },
  {
    id: 'dagger',
    name: '단검',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'dagger',
    rarity: 'common',
    required_level: 1,
    bonus: bonus({ attack: 1, accuracy: 2 }),
    value: 20,
  },
  {
    id: 'hunting_bow',
    name: '사냥 활',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'bow',
    rarity: 'common',
    required_level: 1,
    bonus: bonus({ attack: 2, accuracy: 1 }),
    value: 20,
  },
  {
    id: 'iron_sword',
    name: '철검',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'sword',
    rarity: 'uncommon',
    required_level: 3,
    bonus: bonus({ attack: 5, accuracy: 1 }),
    value: 90,
  },
  {
    id: 'war_hammer',
    name: '전쟁 망치',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'sword',
    rarity: 'rare',
    required_level: 8,
    bonus: bonus({ attack: 9 }),
    value: 240,
  },
  {
    id: 'leather_armor',
    name: '가죽 갑옷',
    kind: 'equipment',
    slot: 'armor',
    rarity: 'common',
    required_level: 2,
    bonus: bonus({ max_hp: 10, defense: 2 }),
    value: 60,
  },
  {
    id: 'chain_mail',
    name: '사슬 갑옷',
    kind: 'equipment',
    slot: 'armor',
    rarity: 'uncommon',
    required_level: 5,
    bonus: bonus({ max_hp: 20, defense: 5 }),
    value: 180,
  },
  {
    id: 'witch_staff',
    name: '마녀의 지팡이',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'staff',
    rarity: 'rare',
    required_level: 6,
    bonus: bonus({ attack: 7 }),
    value: 260,
  },
  {
    id: 'copper_ring',
    name: '구리 반지',
    kind: 'equipment',
    slot: 'accessory_1',
    rarity: 'common',
    required_level: 1,
    bonus: bonus({ evasion: 1 }),
    value: 35,
  },
  {
    id: 'lucky_charm',
    name: '행운의 부적',
    kind: 'equipment',
    slot: 'accessory_1',
    rarity: 'rare',
    required_level: 2,
    bonus: bonus({ accuracy: 2, evasion: 1 }),
    value: 120,
  },
  { id: 'miner_pick', name: '광부의 곡괭이', kind: 'material', value: 40 },
  // Key pouch (D-208): quest items; the quest ending removes them.
  {
    id: 'gate_pass',
    name: '성문 통행패',
    kind: 'quest',
    value: 0,
    expires_with: 'rat_cull',
    description: '경비대장이 맡긴 쥐잡이 의뢰의 증표. 성문 밖으로 나갈 때 보여 준다.',
  },
  {
    id: 'rat_tail',
    name: '쥐 꼬리 증표',
    kind: 'quest',
    value: 0,
    expires_with: 'rat_cull',
    description: '잡은 쥐의 수를 세는 증거.',
  },
];

export const itemDef = (id: string): ItemDef | undefined => MOCK_ITEMS.find((i) => i.id === id);

/** HP restored by a usable consumable (server rule; the client never computes it). */
export const HEAL_BY_ITEM: Record<string, number> = { health_potion: 40, healing_herb: 20 };

/**
 * Weapon family of the starting-weapon options the mock offers. Weapon proficiency and skills
 * make a class selectable (D-029): the first matching one is offered by the mock rule below.
 */
export const CLASS_BY_WEAPON: Record<WeaponType, Job> = {
  sword: 'warrior',
  staff: 'mage',
  dagger: 'scout',
  bow: 'ranger',
};
/** Mock rule (design hypothesis): proficiency level this high AND one discovered skill. */
export const CLASS_PROFICIENCY_LEVEL = 3;

/**
 * Skills the mock can reveal. Kept out of every snapshot until `discoverSkill` runs, so a fresh
 * world shows none (D-035). This table exists only in the mock, never in app code.
 */
export const DISCOVERABLE: Record<string, SkillDef> = {
  scouting: {
    id: 'scouting',
    name: '정찰',
    kind: 'exploration',
    description: '흔적과 기척을 읽는 감.',
  },
  power_strike: {
    id: 'power_strike',
    name: '강타',
    kind: 'active',
    description: '검에 힘을 실어 내려치는 기술.',
    requires_weapon: 'sword',
    requirements: { attack: 3 },
  },
  aimed_shot: {
    id: 'aimed_shot',
    name: '조준 사격',
    kind: 'active',
    description: '활시위를 당겨 한 곳을 노린다.',
    requires_weapon: 'bow',
  },
  guard: {
    id: 'guard',
    name: '방어',
    kind: 'active',
    description: 'HP가 바닥날 때 버텨 내는 기술.',
    requirements: { defense: 5 },
    mastery_effects: ['피해 감소율이 오른다.'],
  },
};

/** Signature skills of tamed monsters (server fixture `catalog_unit_skills.json`). */
export const MOCK_UNIT_SKILLS: UnitSkillDef[] = [
  {
    id: 'pack_hunt',
    species: 'wolf',
    name: '무리 사냥',
    kind: 'active',
    unlock_level: 3,
    description: '아군과 근접한 표적을 공격력 ×1.4 로 문다. 쿨다운 50틱.',
  },
  {
    id: 'charge',
    species: 'forest_boar',
    name: '돌진',
    kind: 'active',
    unlock_level: 3,
    description: '사거리 4 안의 적에게 두 배 속도로 달려 첫 타 ×1.5. 쿨다운 75틱.',
  },
];

/**
 * The wire form of a discovered skill for the equipped weapon (server rule): `usable: false` only
 * when a weapon technique's family is not held; spells and unbound skills are sent as they are.
 */
export function skillForWeapon(def: SkillDef, weapon: WeaponType | null): SkillDef {
  const blocked = def.requires_weapon !== undefined && def.requires_weapon !== weapon;
  return blocked ? { ...def, usable: false } : def;
}
