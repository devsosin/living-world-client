import type { CodexEntry, CodexIndex, CodexTable } from '@/domain/codex';
import type { WorldSnapshot } from '@/domain/snapshot';

/**
 * Mock codex: only what the mock character has discovered (design/27). Items and skills come from
 * the snapshot catalog; the species and dungeon are fixed fixtures. No totals, no undiscovered rows.
 */
const SPECIES: CodexEntry[] = [
  { id: 'forest_boar', name: '숲멧돼지', discovered_rev: 1, table: 'species', capturable: true },
  { id: 'wolf', name: '늑대', discovered_rev: 2, table: 'species', capturable: true },
  { id: 'orc_scout', name: '오크 정찰병', discovered_rev: 3, table: 'species', capturable: false },
];

const DUNGEONS: CodexEntry[] = [
  {
    id: 'old_mine',
    name: '버려진 광산',
    discovered_rev: 4,
    table: 'dungeon',
    recommended_level: 3,
  },
];

export function mockCodexRev(snapshot: Pick<WorldSnapshot, 'catalog'>): number {
  return (
    SPECIES.length +
    DUNGEONS.length +
    (snapshot.catalog?.items.length ?? 0) +
    (snapshot.catalog?.skills.length ?? 0)
  );
}

function rows(snapshot: WorldSnapshot, table: string): CodexEntry[] | null {
  const catalog = snapshot.catalog;
  switch (table) {
    case 'species':
      return SPECIES;
    case 'dungeons':
      return DUNGEONS;
    case 'items':
      return (catalog?.items ?? []).map((def, i) => ({
        id: def.id,
        name: def.name,
        discovered_rev: 10 + i,
        table: 'item',
        def,
      }));
    case 'skills':
      return (catalog?.skills ?? []).map((def, i) => ({
        id: def.id,
        name: def.name,
        discovered_rev: 30 + i,
        table: 'skill',
        def,
      }));
    default:
      return null;
  }
}

export function mockCodexIndex(snapshot: WorldSnapshot): CodexIndex {
  const tables = ['species', 'items', 'skills', 'dungeons'];
  return {
    catalog_version: 1,
    codex_rev: mockCodexRev(snapshot),
    tables: tables.map((table) => ({ table, count: rows(snapshot, table)?.length ?? 0 })),
  };
}

export function mockCodexTable(snapshot: WorldSnapshot, table: string): CodexTable | null {
  const entries = rows(snapshot, table);
  if (!entries) return null;
  return { table, catalog_version: 1, codex_rev: mockCodexRev(snapshot), entries };
}
