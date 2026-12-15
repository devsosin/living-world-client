import { useId, useState } from 'react';
import {
  CODEX_TABLES,
  filterCodex,
  tableCount,
  type CodexEntry,
  type CodexTableId,
} from '@/domain/codex';
import { codexDetails, codexSummary } from '@/domain/codexView';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { ItemHint } from '@/ui/common/ItemHint';
import { SkillIcon } from '@/ui/common/SkillIcon';
import { useCodexIndex, useCodexTable } from '@/ui/hooks/useCodex';
import { SpeciesThumb } from './SpeciesThumb';

interface Props {
  className?: string;
}

function EntryIcon({ entry }: { entry: CodexEntry }) {
  switch (entry.table) {
    case 'species':
      return <SpeciesThumb id={entry.id} />;
    case 'item':
      return (
        <ItemHint def={entry.def} plain className="min-h-0">
          <ItemIcon def={entry.def} className="scale-150" />
        </ItemHint>
      );
    case 'skill':
      return <SkillIcon kind={entry.def.kind} icon={entry.def.icon} />;
    default:
      return (
        <span aria-hidden="true" className="w-6 text-center text-lg">
          {entry.table === 'dungeon' ? '⛰' : '★'}
        </span>
      );
  }
}

function Row({ entry }: { entry: CodexEntry }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const details = codexDetails(entry);
  return (
    <li className="rounded border border-neutral-700 bg-neutral-800">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-12 w-full items-center gap-3 p-2 text-left"
      >
        <span className="flex w-12 shrink-0 items-center justify-center">
          <EntryIcon entry={entry} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{entry.name}</span>
          <span className="truncate text-xs text-neutral-400">{codexSummary(entry)}</span>
        </span>
      </button>
      <div id={panelId} hidden={!open} className="border-t border-neutral-700 p-2 text-sm">
        {details.length === 0 ? (
          <p className="text-neutral-400">알려진 내용이 아직 적다.</p>
        ) : (
          <ul className="flex flex-col gap-1 text-neutral-300">
            {details.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

/**
 * Codex (도감): what this character has discovered, read from `/api/codex` (design/27). The server
 * filters; undiscovered entries and totals are never sent, so there are no "?" slots or hidden counts
 * (owner decision, open question 142).
 */
export function Bestiary({ className }: Props) {
  const [table, setTable] = useState<CodexTableId>('species');
  const [query, setQuery] = useState('');
  const index = useCodexIndex();
  const list = useCodexTable(table);
  const entries = filterCodex(list.data?.entries ?? [], query);
  const label = CODEX_TABLES.find((t) => t.id === table)?.label ?? '';
  return (
    <section aria-label="도감" className={`flex min-h-0 flex-col gap-2 p-2 ${className ?? ''}`}>
      <div role="tablist" aria-label="도감 분류" className="flex gap-1 overflow-x-auto">
        {CODEX_TABLES.map((t) => {
          const count = tableCount(index.data, t.id);
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={table === t.id}
              onClick={() => setTable(t.id)}
              className={`min-h-11 shrink-0 rounded px-3 text-sm ${
                table === t.id ? 'bg-neutral-600 font-semibold' : 'bg-neutral-800 text-neutral-300'
              }`}
            >
              {t.label}
              {count !== undefined && (
                <span className="ml-1 text-xs text-neutral-400">{count}</span>
              )}
            </button>
          );
        })}
      </div>
      <input
        type="search"
        aria-label={`${label} 이름 검색`}
        placeholder="이름 검색"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-2 text-sm"
      />
      <div role="tabpanel" aria-label={`${label} 목록`} className="min-h-0 flex-1 overflow-y-auto">
        {list.isError ? (
          <p role="alert" className="text-sm text-red-300">
            도감을 불러오지 못했다.
          </p>
        ) : list.isPending ? (
          <p className="text-sm text-neutral-400">불러오는 중…</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-neutral-400">
            {query.trim()
              ? '찾는 이름이 없다.'
              : '아직 발견한 것이 없다. 모험하며 마주치면 기록된다.'}
          </p>
        ) : (
          <ul aria-label={`${label} 도감`} className="flex flex-col gap-1">
            {entries.map((e) => (
              <Row key={e.id} entry={e} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
