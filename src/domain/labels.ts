/**
 * Display names for server ids (docs 15). The server sends ids only; unknown ids get a generic
 * label so a raw id such as `forest_boar` never reaches the screen.
 */
export type LabelKind = 'skill' | 'species' | 'item';

const SKILLS: Record<string, string> = {
  fireball: '화염구',
  guard: '방패 방어',
  tame: '포획',
  taming: '조련',
  bite: '물어뜯기',
};

const SPECIES: Record<string, string> = {
  wolf: '늑대',
  forest_boar: '숲멧돼지',
  orc_scout: '오크 정찰병',
};

const ITEMS: Record<string, string> = {
  wolf_pelt: '늑대 가죽',
};

const TABLES: Record<LabelKind, Record<string, string>> = {
  skill: SKILLS,
  species: SPECIES,
  item: ITEMS,
};

const UNKNOWN: Record<LabelKind, string> = {
  skill: '알 수 없는 스킬',
  species: '알 수 없는 몬스터',
  item: '알 수 없는 아이템',
};

/** Own-key lookup, so ids such as `constructor` are treated as unknown. */
export function labelOf(kind: LabelKind, id: string | null | undefined): string {
  const table = TABLES[kind];
  return id && Object.hasOwn(table, id) ? table[id]! : UNKNOWN[kind];
}

export const skillName = (id: string | null | undefined) => labelOf('skill', id);
export const speciesName = (id: string | null | undefined) => labelOf('species', id);
export const itemName = (id: string | null | undefined) => labelOf('item', id);

/** PHASE 2 labels for fixed wire enums (stat keys, slots, weapon families, jobs, rarities). */
const STATS: Record<string, string> = {
  max_hp: '최대 HP',
  max_mp: '최대 MP',
  attack: '공격',
  defense: '방어',
  accuracy: '명중',
  evasion: '회피',
  crit_chance: '치명타 확률',
  move_speed: '이동 속도',
  attack_speed: '공격 속도',
  stamina_max: '스태미나',
};
/** Base stats (design/33, D-122: 4 kinds; the screen still draws whatever list the server sends). */
const BASE_STATS: Record<string, string> = { str: '힘', vit: '체력', agi: '민첩', int: '지능' };
const PART_SOURCES: Record<string, string> = {
  stat: '스탯',
  gear: '장비',
  skill: '스킬',
  passive: '단련',
  mastery: '숙련',
};
const SLOTS: Record<string, string> = {
  weapon: '무기',
  armor: '방어구',
  accessory: '장신구',
  accessory_1: '장신구 1',
  accessory_2: '장신구 2',
};
const WEAPON_TYPES_KO: Record<string, string> = {
  sword: '검',
  staff: '지팡이',
  dagger: '단검',
  bow: '활',
};
const JOBS: Record<string, string> = {
  adventurer: '모험가',
  warrior: '전사',
  mage: '마법사',
  scout: '정찰자',
  ranger: '사수',
  merchant: '상인',
  sentinel: '파수꾼',
};
const RARITIES: Record<string, string> = { common: '일반', uncommon: '고급', rare: '희귀' };
const ITEM_KINDS: Record<string, string> = {
  consumable: '소모품',
  material: '재료',
  equipment: '장비',
  quest: '의뢰 아이템',
};

const own = (table: Record<string, string>, key: string | null | undefined, fallback: string) =>
  key && Object.hasOwn(table, key) ? table[key]! : fallback;

export const statLabel = (k: string) => own(STATS, k, '능력치');
export const baseStatLabel = (k: string) => own(BASE_STATS, k, '스탯');
export const partSourceLabel = (k: string) => own(PART_SOURCES, k, '기타');
export const slotLabel = (k: string) => own(SLOTS, k, '장비 칸');
export const weaponTypeLabel = (k: string | null | undefined) => own(WEAPON_TYPES_KO, k, '무기');
const WEAPON_NEEDED_KO: Record<string, string> = {
  sword: '검이',
  staff: '지팡이가',
  dagger: '단검이',
  bow: '활이',
};
/** "활이 필요해요": why a weapon technique is off; generic when the family is unknown. */
export const weaponNeededText = (k: string | null | undefined): string =>
  `${(k && Object.hasOwn(WEAPON_NEEDED_KO, k) && WEAPON_NEEDED_KO[k]) || '맞는 무기가'} 필요해요`;
export const jobLabel = (k: string | null | undefined) => own(JOBS, k, '알 수 없는 직업');
export const rarityLabel = (k: string | null | undefined) => own(RARITIES, k, '일반');
export const itemKindLabel = (k: string | null | undefined) => own(ITEM_KINDS, k, '아이템');

/** Item name: the snapshot catalog first (the server's own name), then the static table, never a raw id. */
export function itemLabel(
  catalog: { items: readonly { id: string; name: string }[] } | undefined,
  id: string | null | undefined,
): string {
  const found = catalog?.items.find((i) => i.id === id);
  return found ? found.name : itemName(id);
}

/** One line per weapon family for the starting-weapon cards. Says nothing about classes (D-029 correction). */
const WEAPON_BLURBS: Record<string, string> = {
  sword: '균형 잡힌 근접 무기. 가까이서 맞서 싸운다.',
  staff: '마력을 북돋는 지팡이. 마법을 쓰기에 알맞다.',
  dagger: '가볍고 빠른 단검. 정확하게 찌른다.',
  bow: '멀리서 쏘는 활. 거리를 두고 싸운다.',
};
export const weaponBlurb = (k: string | null | undefined) =>
  own(WEAPON_BLURBS, k, '손에 익을 무기.');
