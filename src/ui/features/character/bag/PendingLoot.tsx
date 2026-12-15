import type { ActionDraft, ActionId } from '@/domain/actions';
import { itemLabel } from '@/domain/labels';
import type { Catalog, PendingLootEntry } from '@/domain/items';
import { itemById } from '@/domain/bagView';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { ItemHint } from '@/ui/common/ItemHint';

interface Props {
  loot: readonly PendingLootEntry[];
  catalog: Catalog | undefined;
  offered: readonly ActionId[];
  bagFull: boolean;
  busy: boolean;
  onSubmit(draft: ActionDraft): void;
}

/** Drops left behind because the bag was full; claiming needs a free slot (the server answers BAG_FULL otherwise). */
export function PendingLoot({ loot, catalog, offered, bagFull, busy, onSubmit }: Props) {
  if (loot.length === 0) return null;
  return (
    <section aria-label="두고 온 전리품" className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-amber-300">두고 온 전리품 {loot.length}</h3>
      {bagFull && <p className="text-xs text-neutral-400">칸을 비우면 가져올 수 있다.</p>}
      <ul className="flex flex-col gap-1">
        {loot.map((l) => (
          <li
            key={l.item}
            className="flex items-center justify-between gap-2 rounded bg-neutral-800 px-2 py-1 text-sm"
          >
            <ItemHint def={itemById(catalog, l.item)} count={l.count}>
              <ItemIcon def={itemById(catalog, l.item)} />
              {itemLabel(catalog, l.item)} ×{l.count}
            </ItemHint>
            <button
              type="button"
              disabled={busy || !offered.includes('claim_loot')}
              onClick={() => onSubmit({ action_id: 'claim_loot', target_id: l.item })}
              className="min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-700 disabled:opacity-50"
            >
              챙기기<span className="sr-only"> {itemLabel(catalog, l.item)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
