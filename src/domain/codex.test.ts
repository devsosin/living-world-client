import { describe, expect, it } from 'vitest';
import { filterCodex, tableCount, type CodexEntry, type CodexIndex } from './codex';

const entries: CodexEntry[] = [
  { id: 'wolf', name: '늑대', discovered_rev: 1, table: 'species', capturable: true },
  { id: 'forest_boar', name: '숲멧돼지', discovered_rev: 2, table: 'species', capturable: true },
];

describe('codex helpers', () => {
  it('filters by name and keeps all for an empty query', () => {
    expect(filterCodex(entries, ' 멧돼지 ').map((e) => e.id)).toEqual(['forest_boar']);
    expect(filterCodex(entries, '')).toHaveLength(2);
    expect(filterCodex(entries, '없음')).toEqual([]);
  });

  it('reads a table count and is undefined for unknown tables', () => {
    const index: CodexIndex = {
      catalog_version: 1,
      codex_rev: 3,
      tables: [{ table: 'species', count: 2 }],
    };
    expect(tableCount(index, 'species')).toBe(2);
    expect(tableCount(index, 'items')).toBeUndefined();
    expect(tableCount(undefined, 'species')).toBeUndefined();
  });
});
