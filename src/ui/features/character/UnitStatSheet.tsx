import { useState } from 'react';
import type { ActionId } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { baseStatLabel } from '@/domain/labels';
import { formatCount } from '@/domain/numberFormat';
import { unitAllocationBlock, unitSheetView } from '@/domain/unitStatView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

/**
 * Stat sheet of one army unit (design/33 D-131): the four stats with makeup and rarity cap, unspent
 * points and a `+` that opens a confirm step (final, no respec: same pattern as the player's).
 * Everything shown is the server's; the screen only sends `allocate_unit_stat` and redraws from the
 * snapshot that confirms it. A unit without a sheet draws nothing.
 */
export function UnitStatSheet(props: Props) {
  // The hooks of the inner part need the API context; a unit without a sheet never mounts it.
  return props.unit.stat_entries?.length ? <SheetBody {...props} /> : null;
}

interface Props {
  unit: Unit;
  offered: readonly ActionId[];
  inBattle: boolean;
}

function SheetBody({ unit, offered, inBattle }: Props) {
  const view = unitSheetView(unit);
  const [picked, setPicked] = useState<string | null>(null);
  const { submit, pending, rejection } = useGuardedSubmit();
  if (!view) return null;
  const block = unitAllocationBlock({ inBattle, offered }, unit);
  const open = view.unspent > 0 ? (view.stats.find((s) => s.id === picked) ?? null) : null;

  return (
    <details className="text-sm" open={view.unspent > 0 ? true : undefined}>
      <summary className="min-h-11 cursor-pointer py-2 text-neutral-300">
        스탯
        {view.unspent > 0 && (
          <span
            aria-label={`남은 스탯 포인트 ${formatCount(view.unspent)}개`}
            className="ml-2 rounded bg-amber-900/60 px-1.5 text-xs text-amber-200 tabular-nums"
          >
            포인트 {formatCount(view.unspent)}
          </span>
        )}
      </summary>
      <ul aria-label={`${unit.name} 스탯`} className="flex flex-col gap-1">
        {view.stats.map((s) => (
          <li
            key={s.id}
            className={`flex items-center gap-2 rounded border px-2 py-1 ${open?.id === s.id ? 'border-amber-300 bg-neutral-800' : 'border-neutral-700'}`}
          >
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-semibold">{baseStatLabel(s.id)}</span>
                <span className="text-lg tabular-nums">{formatCount(s.total)}</span>
                <span className="text-xs text-neutral-400 tabular-nums">
                  / 상한 {formatCount(s.cap)}
                </span>
                {s.capped && (
                  <span className="rounded border border-neutral-500 px-1 text-xs text-neutral-300">
                    상한 도달
                  </span>
                )}
              </p>
              <p className="text-xs break-words text-neutral-400">{s.composition}</p>
            </div>
            {view.unspent > 0 && (
              <button
                type="button"
                aria-label={`${unit.name} ${baseStatLabel(s.id)} 올리기`}
                aria-pressed={open?.id === s.id}
                disabled={block !== null || s.capped}
                onClick={() => setPicked(open?.id === s.id ? null : s.id)}
                className="min-h-11 min-w-11 shrink-0 rounded border border-amber-300/70 text-lg font-bold hover:bg-neutral-700 disabled:border-neutral-700 disabled:text-neutral-500"
              >
                +
              </button>
            )}
          </li>
        ))}
      </ul>
      {block && (
        <p role="note" className="mt-1 text-neutral-300">
          {block}
        </p>
      )}
      {open && (
        <div
          role="group"
          aria-label={`${unit.name} ${baseStatLabel(open.id)} 배분`}
          className="mt-1 flex flex-col gap-2 rounded border border-amber-300/60 bg-neutral-900 p-2"
        >
          <p className="font-semibold">
            {unit.name} · {baseStatLabel(open.id)} <span className="text-amber-300">+1</span>
          </p>
          <p className="text-neutral-300 tabular-nums">
            지금 {formatCount(open.total)} · 상한 {formatCount(open.cap)}
          </p>
          <p className="text-amber-200">한 번 올린 스탯은 되돌릴 수 없습니다.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                submit(
                  {
                    action_id: 'allocate_unit_stat',
                    target_id: String(unit.id),
                    choice_id: open.id,
                  },
                  () => setPicked(null),
                )
              }
              className="min-h-11 flex-1 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
            >
              {baseStatLabel(open.id)} +1 확정
            </button>
            <button type="button" onClick={() => setPicked(null)} className="min-h-11 px-3">
              취소
            </button>
          </div>
        </div>
      )}
      {rejection && (
        <p role="alert" className="mt-1 text-red-300">
          {rejection}
        </p>
      )}
    </details>
  );
}
