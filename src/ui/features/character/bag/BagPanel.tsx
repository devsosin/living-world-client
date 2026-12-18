import { useState } from 'react';
import { bagCells, bagFill } from '@/domain/bagView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { BagGrid } from './BagGrid';
import { ItemDetail, type Selection } from './ItemDetail';
import { PendingLoot } from './PendingLoot';

/** 가방 24칸 · 전리품 보류 (장비는 상태 탭). Every change is a server action; the screen follows the next snapshot. */
export function BagPanel() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [selection, setSelection] = useState<Selection | null>(null);
  if (!data) return null;

  const { character: c, catalog, available_actions: offered, pending_loot: loot = [] } = data;
  const fill = bagFill(c);
  const cells = bagCells(c);
  // A stale selection (the item left the bag / slot) closes itself.
  const shown =
    selection &&
    (selection.from === 'bag'
      ? c.inventory.stacks[selection.index]?.item === selection.item
      : !!c.equipment?.[selection.slot])
      ? selection
      : null;

  return (
    <section aria-label="가방" className="flex flex-col gap-3">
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
      {shown && (
        <ItemDetail
          selection={shown}
          character={c}
          catalog={catalog}
          offered={offered}
          busy={pending}
          rejection={rejection}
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
