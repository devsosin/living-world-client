import { useState } from 'react';
import type { Catalog } from '@/domain/items';
import { formatCount } from '@/domain/numberFormat';
import {
  attributeText,
  knownAttributes,
  partLabel,
  partValueText,
  visibleParts,
} from '@/domain/statView';
import type { AttributeEntry } from '@/domain/stats';

interface Props {
  attributes: readonly AttributeEntry[];
  catalog: Catalog | undefined;
  /** Six legacy values, shown flat when the server sends no `attributes`. */
  fallback: Record<string, number>;
  label(id: string): string;
}

/** Derived values; pressing one opens "공격력 15 = 힘 기본식 +14 + 장비 +1" so every number explains itself. */
export function AttributeList({ attributes: all, catalog, fallback, label }: Props) {
  const attributes = knownAttributes(all);
  const [openId, setOpenId] = useState<string | null>(null);
  if (attributes.length === 0) {
    return (
      <dl aria-label="능력치" className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
        {Object.entries(fallback).map(([id, v]) => (
          <div key={id} className="flex justify-between">
            <dt className="text-neutral-400">{label(id)}</dt>
            <dd className="tabular-nums">{formatCount(v)}</dd>
          </div>
        ))}
      </dl>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold">능력치</h3>
      <ul aria-label="능력치" className="flex flex-col">
        {attributes.map((a) => {
          const open = openId === a.id;
          const parts = visibleParts(a.parts);
          return (
            <li key={a.id} className="border-b border-neutral-800 last:border-b-0">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={`attr-parts-${a.id}`}
                onClick={() => setOpenId(open ? null : a.id)}
                className="flex min-h-11 w-full items-center justify-between gap-2 text-left text-sm"
              >
                <span className="text-neutral-300">{label(a.id)}</span>
                <span className="flex items-center gap-1 tabular-nums">
                  {attributeText(a.id, a.value)}
                  <span aria-hidden="true" className="text-xs text-neutral-500">
                    {open ? '▲' : '▼'}
                  </span>
                </span>
              </button>
              {open && (
                <p id={`attr-parts-${a.id}`} className="pb-2 text-xs break-words text-neutral-300">
                  {label(a.id)} {attributeText(a.id, a.value)} ={' '}
                  {parts.length === 0
                    ? '구성 정보 없음'
                    : parts.map((p, i) => (
                        <span key={`${p.source}-${p.ref}-${i}`}>
                          {i > 0 && ' + '}
                          {partLabel(p, catalog)} {partValueText(a.id, p.value)}
                        </span>
                      ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
