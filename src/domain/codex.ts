import type { ItemDef } from './items';
import type { SkillDef } from './skills';

/**
 * Codex (도감, design/27): the catalog entries this character has discovered. The server filters
 * (D-046, owner decision 142) and sends no totals, so the client never draws "?" slots or counts of
 * what is still hidden.
 */
export type CodexTableId = 'species' | 'items' | 'skills' | 'dungeons';

/** Tabs in display order. The API has no `bosses`/`classes` table yet; bosses arrive inside `species`. */
export const CODEX_TABLES: readonly { id: CodexTableId; label: string }[] = [
  { id: 'species', label: '몬스터' },
  { id: 'items', label: '아이템' },
  { id: 'skills', label: '스킬' },
  { id: 'dungeons', label: '던전' },
];

export interface CodexIndex {
  catalog_version: number;
  /** Bumps whenever this character discovers something new; the cache key with `catalog_version`. */
  codex_rev: number;
  /** Discovered count per table (may be 0). */
  tables: { table: string; count: number }[];
}

interface EntryBase {
  /** Server id; art file names derive from it (design/25). */
  id: string;
  name: string;
  discovered_rev: number;
}

export type CodexEntry = EntryBase &
  (
    | { table: 'species'; capturable: boolean }
    | { table: 'item'; def: ItemDef }
    | { table: 'skill'; def: SkillDef }
    | { table: 'class'; advanced: boolean }
    | { table: 'dungeon'; recommended_level: number }
  );

export interface CodexTable {
  table: string;
  catalog_version: number;
  codex_rev: number;
  entries: CodexEntry[];
}

/** Name filter (case-insensitive, whitespace trimmed); an empty query keeps everything. */
export function filterCodex(entries: readonly CodexEntry[], query: string): CodexEntry[] {
  const q = query.trim().toLowerCase();
  return q === '' ? [...entries] : entries.filter((e) => e.name.toLowerCase().includes(q));
}

export function tableCount(index: CodexIndex | undefined, table: CodexTableId): number | undefined {
  return index?.tables.find((t) => t.table === table)?.count;
}
