import { useState } from 'react';
import { baseStatLabel, statLabel } from '@/domain/labels';
import { formatCount } from '@/domain/numberFormat';
import { allocationBlock, statComposition } from '@/domain/statView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { AllocationPanel } from './AllocationPanel';
import { AttributeList } from './AttributeList';

/**
 * 능력 (design/33): the base stats with their makeup and the `+` that opens the allocation
 * confirm, then every derived value with the list that adds up to it. The server decides
 * everything: this only sends `allocate_stat` and redraws from the snapshot it confirms.
 */
export function AbilitySheet() {
  const { data } = useSnapshot();
  const [picked, setPicked] = useState<string | null>(null);
  const { submit, pending, rejection } = useGuardedSubmit();
  if (!data) return null;
  const { character: c, catalog } = data;
  const stats = c.base_stats ?? [];
  const unspent = c.unspent_points ?? 0;
  const block = allocationBlock(data);
  // The picked stat vanishes (reset, snapshot without it) or the points run out: the panel closes itself.
  const open = unspent > 0 && stats.some((s) => s.id === picked) ? picked : null;

  if (stats.length === 0) {
    return (
      <section aria-label="능력" className="text-sm text-neutral-400">
        이 서버는 스탯 정보를 아직 보내지 않는다. 아래 상태 탭에서 능력치를 볼 수 있다.
      </section>
    );
  }

  return (
    <section aria-label="능력" className="flex flex-col gap-3">
      <div className="relative">
        {open && (
          <AllocationPanel
            key={open}
            stat={open}
            anchor={(stats.findIndex((s) => s.id === open) + 0.5) / stats.length}
            stateVersion={data.state_version}
            pending={pending}
            onConfirm={() =>
              submit({ action_id: 'allocate_stat', target_id: open }, () => setPicked(null))
            }
            onClose={() => setPicked(null)}
          />
        )}
        <ul aria-label="스탯" className="grid grid-cols-4 gap-1.5">
          {stats.map((s) => (
            <li key={s.id} className="min-w-0">
              <button
                type="button"
                aria-label={`${baseStatLabel(s.id)} 올리기`}
                aria-expanded={open === s.id}
                disabled={unspent === 0 || block !== null}
                onClick={() => setPicked(open === s.id ? null : s.id)}
                className={`flex min-h-11 w-full flex-col items-center gap-0.5 rounded border px-1 py-1.5 enabled:hover:bg-neutral-800 disabled:text-neutral-400 ${open === s.id ? 'border-amber-300 bg-neutral-800' : unspent > 0 && block === null ? 'border-amber-300/60' : 'border-neutral-700'}`}
              >
                <span className="text-sm font-semibold">{baseStatLabel(s.id)}</span>
                <span className="text-xl tabular-nums">{formatCount(s.total)}</span>
                <span className="text-[11px] leading-tight break-keep text-neutral-400">
                  {statComposition(s)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-center text-sm text-neutral-400">
        스탯 포인트{' '}
        <strong
          aria-label={`남은 스탯 포인트 ${formatCount(unspent)}개`}
          className={`text-base tabular-nums ${unspent > 0 ? 'text-amber-300' : 'text-neutral-300'}`}
        >
          {formatCount(unspent)}
        </strong>
      </p>
      {block && (
        <p role="note" className="text-sm text-neutral-300">
          {block}
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
      <AttributeList
        attributes={c.attributes ?? []}
        catalog={catalog}
        fallback={(c.effective_stats ?? c.stats) as unknown as Record<string, number>}
        label={statLabel}
      />
    </section>
  );
}
