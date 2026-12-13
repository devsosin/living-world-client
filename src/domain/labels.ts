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
