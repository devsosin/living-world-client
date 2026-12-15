import type { ActionId } from '@/domain/actions';
import type { UnitTraitDef } from '@/domain/variant';
import { PENDING_LIMIT, type PendingTamed, type Unit } from '@/domain/army';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { PendingTamedItem } from './PendingTamedItem';

interface Props {
  pending: PendingTamed;
  army: Unit[];
  offered: readonly ActionId[];
  unitTraits?: UnitTraitDef[];
}

/**
 * Captures that did not fit in the army (inside the army panel; the 부대 tab on mobile). Nothing
 * here blocks battles or movement. No optimistic update: the list changes with the next snapshot.
 */
export function PendingTamedList({ pending, army, offered, unitTraits }: Props) {
  const { submit, pending: busy, rejection } = useGuardedSubmit();
  if (pending.units.length === 0) return null;
  return (
    <section aria-label="보류 중인 포획 개체" className="flex flex-col gap-1 text-sm">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">보류 중</h3>
        <span aria-label="보류 개수">
          {pending.units.length}/{PENDING_LIMIT}
        </span>
      </div>
      <p className="text-neutral-400">
        부대가 가득 차 편입하지 못한 개체입니다. 편입하거나 교체·방생을 고르세요. 한도를 넘으면 가장
        오래된 개체가 자동으로 방생됩니다.
      </p>
      <ul className="flex flex-col gap-1">
        {pending.units.map((u) => (
          <PendingTamedItem
            key={u.id}
            unit={u}
            army={army}
            offered={offered}
            unitTraits={unitTraits}
            busy={busy}
            onSubmit={(draft) => submit(draft)}
          />
        ))}
      </ul>
      {busy && (
        <p role="status" className="text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
