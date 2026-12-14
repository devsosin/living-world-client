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
};
const RARITIES: Record<string, string> = { common: '일반', uncommon: '고급', rare: '희귀' };
const ITEM_KINDS: Record<string, string> = {
  consumable: '소모품',
  material: '재료',
  equipment: '장비',
};

const own = (table: Record<string, string>, key: string | null | undefined, fallback: string) =>
  key && Object.hasOwn(table, key) ? table[key]! : fallback;

export const statLabel = (k: string) => own(STATS, k, '능력치');
export const slotLabel = (k: string) => own(SLOTS, k, '장비 칸');
export const weaponTypeLabel = (k: string | null | undefined) => own(WEAPON_TYPES_KO, k, '무기');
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
