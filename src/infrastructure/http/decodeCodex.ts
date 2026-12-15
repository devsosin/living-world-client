import type { CodexEntry, CodexIndex, CodexTable } from '@/domain/codex';
import { DecodeError } from './decode';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function need(ok: boolean, what: string): asserts ok {
  if (!ok) throw new DecodeError(what);
}

export function decodeCodexIndex(body: unknown): CodexIndex {
  need(isObject(body), 'codex index is not an object');
  need(typeof body.catalog_version === 'number', 'codex.catalog_version');
  need(typeof body.codex_rev === 'number', 'codex.codex_rev');
  need(Array.isArray(body.tables), 'codex.tables');
  const tables = body.tables.flatMap((t: unknown) =>
    isObject(t) && typeof t.table === 'string' && typeof t.count === 'number'
      ? [{ table: t.table, count: t.count }]
      : [],
  );
  return { catalog_version: body.catalog_version, codex_rev: body.codex_rev, tables };
}

/** One row; a row of a variant this client does not know is dropped instead of failing the list. */
function decodeEntry(v: unknown): CodexEntry | null {
  if (!isObject(v)) return null;
  if (typeof v.id !== 'string' || typeof v.name !== 'string') return null;
  const base = {
    id: v.id,
    name: v.name,
    discovered_rev: typeof v.discovered_rev === 'number' ? v.discovered_rev : 0,
  };
  switch (v.table) {
    case 'species':
      return { ...base, table: 'species', capturable: v.capturable === true };
    case 'item':
      return isObject(v.def) ? { ...base, table: 'item', def: v.def as never } : null;
    case 'skill':
      return isObject(v.def) ? { ...base, table: 'skill', def: v.def as never } : null;
    case 'class':
      return { ...base, table: 'class', advanced: v.advanced === true };
    case 'dungeon':
      return typeof v.recommended_level === 'number'
        ? { ...base, table: 'dungeon', recommended_level: v.recommended_level }
        : null;
    default:
      return null;
  }
}

export function decodeCodexTable(body: unknown): CodexTable {
  need(isObject(body), 'codex table is not an object');
  need(typeof body.table === 'string', 'codex.table');
  need(typeof body.catalog_version === 'number', 'codex.catalog_version');
  need(typeof body.codex_rev === 'number', 'codex.codex_rev');
  need(Array.isArray(body.entries), 'codex.entries');
  return {
    table: body.table,
    catalog_version: body.catalog_version,
    codex_rev: body.codex_rev,
    entries: body.entries.flatMap((e: unknown) => decodeEntry(e) ?? []),
  };
}
