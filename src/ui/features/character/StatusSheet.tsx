import { useState } from 'react';
import { formatCount, formatSigned } from '@/domain/numberFormat';
import { statLabel } from '@/domain/labels';
import type { Stats } from '@/domain/stats';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { EquipmentSlots } from './bag/EquipmentSlots';
import { ItemDetail } from './bag/ItemDetail';
import { QuestList } from './QuestList';
import type { EquipSlot } from '@/domain/items';

/** Combat stats the server sends today; HP/MP are the meters above the tabs. */
const COMBAT_STATS: (keyof Stats)[] = ['attack', 'defense', 'accuracy', 'evasion'];

/** 상태: combat stats (effective, with the equipment bonus) and the 4 equipped items. Changes are server actions. */
export function StatusSheet() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [slot, setSlot] = useState<EquipSlot | null>(null);
  if (!data) return null;
  const { character: c, catalog, available_actions: offered } = data;
  const effective = c.effective_stats ?? c.stats;
  // A selection whose slot was emptied closes itself.
  const shown = slot && c.equipment?.[slot] ? slot : null;

  return (
    <section aria-label="상태" className="flex flex-col gap-3">
      <dl aria-label="전투 능력치" className="grid grid-cols-4 gap-x-3 gap-y-1 text-sm">
        {COMBAT_STATS.map((k) => {
          const extra = effective[k] - c.stats[k];
          return (
            <div key={k} className="flex flex-col">
              <dt className="text-xs text-neutral-400">{statLabel(k)}</dt>
              <dd className="tabular-nums">
                {formatCount(effective[k])}
                {extra !== 0 && (
                  <span className={extra > 0 ? 'text-emerald-300' : 'text-red-300'}>
                    {' '}
                    ({formatSigned(extra)})
                  </span>
                )}
              </dd>
            </div>
          );
        })}
      </dl>
      <h3 className="text-sm font-semibold">장비</h3>
      <EquipmentSlots character={c} catalog={catalog} selected={shown} onPick={setSlot} />
      {shown && (
        <ItemDetail
          selection={{ from: 'slot', slot: shown }}
          character={c}
          catalog={catalog}
          offered={offered}
          busy={pending}
          rejection={rejection}
          onSubmit={submit}
          onClose={() => setSlot(null)}
        />
      )}
      <QuestList quests={data.quests} npcs={data.npcs_here} />
      {!shown && rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
