import { useState } from 'react';
import { bagCells, bagFill } from '@/domain/bagView';
import { statLabel } from '@/domain/labels';
import type { Stats } from '@/domain/stats';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { WeaponProficiency } from '../WeaponProficiency';
import { BagGrid } from './BagGrid';
import { EquipmentSlots } from './EquipmentSlots';
import { ItemDetail, type Selection } from './ItemDetail';
import { PendingLoot } from './PendingLoot';

const SHOWN_STATS: (keyof Stats)[] = [
  'attack',
  'defense',
  'accuracy',
  'evasion',
  'max_hp',
  'max_mp',
];

/** 장비 4칸 · 무기 숙련 · 가방 24칸 · 전리품 보류. Every change is a server action; the screen follows the next snapshot. */
export function BagPanel() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [selection, setSelection] = useState<Selection | null>(null);
  if (!data) return null;

  const { character: c, catalog, available_actions: offered, pending_loot: loot = [] } = data;
  const fill = bagFill(c);
  const cells = bagCells(c);
  const effective = c.effective_stats ?? c.stats;
  // A stale selection (the item left the bag / slot) closes itself.
  const shown =
    selection &&
    (selection.from === 'bag'
      ? c.inventory.stacks.some((s) => s.item === selection.item)
      : !!c.equipment?.[selection.slot])
      ? selection
      : null;

  return (
    <section aria-label="가방과 장비" className="flex flex-col gap-3">
      <EquipmentSlots
        character={c}
        catalog={catalog}
        selected={shown?.from === 'slot' ? shown.slot : null}
        onPick={(slot) => setSelection({ from: 'slot', slot })}
      />
      <WeaponProficiency list={c.weapon_proficiency} />
      <dl aria-label="능력치" className="grid grid-cols-3 gap-x-3 gap-y-1 text-sm">
        {SHOWN_STATS.map((k) => {
          const extra = effective[k] - c.stats[k];
          return (
            <div key={k} className="flex flex-col">
              <dt className="text-xs text-neutral-400">{statLabel(k)}</dt>
              <dd className="tabular-nums">
                {effective[k]}
                {extra !== 0 && (
                  <span className={extra > 0 ? 'text-emerald-300' : 'text-red-300'}>
                    {' '}
                    ({extra > 0 ? `+${extra}` : extra})
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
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
      <BagGrid
        cells={cells}
        catalog={catalog}
        selected={shown?.from === 'bag' ? shown.item : null}
        onPick={(item) => setSelection({ from: 'bag', item })}
      />
      {!shown && rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
