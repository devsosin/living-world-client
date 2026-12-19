import { useEffect, useState } from 'react';
import { bagCells, bagFill } from '@/domain/bagView';
import { keyItemRows, unseenKeyItems } from '@/domain/keyPouch';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { BagGrid } from './BagGrid';
import { ItemDetail, type Selection } from './ItemDetail';
import { KeyPouch } from './KeyPouch';
import { PendingLoot } from './PendingLoot';

/** 가방 24칸 · 전리품 보류 (장비는 상태 탭). Every change is a server action; the screen follows the next snapshot. */
export function BagPanel() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [pouchOpen, setPouchOpen] = useState(false);
  const seen = useUiStore((s) => s.seenKeyItems);
  const markSeen = useUiStore((s) => s.markKeyItemsSeen);
  const keyIds = data?.character.key_items?.map((k) => k.item).join(',') ?? '';
  // Looking at the pouch clears the dot; what arrives or leaves meanwhile is kept in step.
  useEffect(() => {
    if (pouchOpen) markSeen(keyIds ? keyIds.split(',') : []);
  }, [pouchOpen, keyIds, markSeen]);
  if (!data) return null;

  const {
    character: c,
    catalog,
    available_actions: offered,
    pending_loot: loot = [],
    quests,
  } = data;
  const fill = bagFill(c);
  const cells = bagCells(c);
  // A stale selection (the item left the bag / slot) closes itself.
  const stillThere = (sel: Selection) =>
    sel.from === 'bag'
      ? c.inventory.stacks[sel.index]?.item === sel.item
      : sel.from === 'key'
        ? !!c.key_items?.some((k) => k.item === sel.item)
        : !!c.equipment?.[sel.slot];
  const shown = selection && stillThere(selection) ? selection : null;
  const rows = keyItemRows(c, catalog, quests);
  const hasNewKey = !pouchOpen && unseenKeyItems(c, seen).length > 0;
  const switchTo = (open: boolean) => {
    setPouchOpen(open);
    setSelection(null);
  };
  const tabClass = (on: boolean) =>
    `min-h-11 flex-1 border-b-2 px-2 text-sm ${on ? 'border-amber-300 font-bold' : 'border-transparent text-neutral-400'}`;

  return (
    <section aria-label="가방" className="flex flex-col gap-3">
      {!pouchOpen && (
        <div className="flex items-center justify-between text-sm">
          <h3 className="font-semibold">
            가방{' '}
            <span className="tabular-nums text-neutral-300">
              {c.inventory.stacks.length}/{cells.length}
            </span>
          </h3>
          {fill !== 'ok' && (
            <span role="status" className="rounded bg-amber-900 px-2 py-0.5 text-amber-200">
              {fill === 'full' ? '가방이 가득 찼다' : '가방이 거의 찼다'}
            </span>
          )}
        </div>
      )}
      <div role="tablist" aria-label="가방 구분" className="flex border-b border-neutral-700">
        <button
          type="button"
          role="tab"
          aria-selected={!pouchOpen}
          onClick={() => switchTo(false)}
          className={tabClass(!pouchOpen)}
        >
          소지품
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pouchOpen}
          onClick={() => switchTo(true)}
          className={tabClass(pouchOpen)}
        >
          열쇠 주머니{' '}
          {rows.length > 0 && <span className="tabular-nums text-neutral-300">{rows.length}</span>}
          {hasNewKey && (
            <span role="status" aria-label="새 열쇠" className="ml-1 text-amber-300">
              ●
            </span>
          )}
        </button>
      </div>
      {pouchOpen ? (
        <KeyPouch
          rows={rows}
          selected={shown?.from === 'key' ? shown.item : null}
          onPick={(item) => setSelection({ from: 'key', item })}
        />
      ) : (
        <>
          <PendingLoot
            loot={loot}
            catalog={catalog}
            offered={offered}
            bagFull={fill === 'full'}
            busy={pending}
            onSubmit={submit}
          />
          <BagGrid
            cells={cells}
            catalog={catalog}
            selected={shown?.from === 'bag' ? shown.index : null}
            onPick={(item, index) => setSelection({ from: 'bag', item, index })}
          />
        </>
      )}
      {shown && (
        <ItemDetail
          selection={shown}
          character={c}
          catalog={catalog}
          offered={offered}
          busy={pending}
          rejection={rejection}
          questTitle={
            shown.from === 'key' ? rows.find((r) => r.item === shown.item)?.quest : undefined
          }
          onSubmit={submit}
          onClose={() => setSelection(null)}
        />
      )}
      {!shown && rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
