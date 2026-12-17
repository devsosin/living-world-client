import { useState } from 'react';
import type { ActionId } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { jobView } from '@/domain/jobView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

interface Props {
  unit: Unit;
  offered: readonly ActionId[];
  inBattle: boolean;
}

/**
 * Job line and tier of an army unit, and the next promotion with the progress of each condition
 * (design/33 D-139, D-147: conditions, no gold). Promotion is final, so it asks first. The server's `can_promote` and `blocked_reason`
 * decide; the unit's job changes only when the confirming snapshot arrives. No job-change UI exists.
 */
export function UnitJobCard(props: Props) {
  // The hooks of the inner part need the API context; a unit without a job never mounts it.
  return props.unit.job ? <JobBody {...props} /> : null;
}

function JobBody({ unit, offered, inBattle }: Props) {
  const view = jobView(unit)!;
  const [asking, setAsking] = useState(false);
  const { submit, pending, rejection } = useGuardedSubmit();
  const promo = view.promotion;
  const offeredNow = offered.includes('promote_unit');
  const reason = promo?.reason ?? (promo && !offeredNow ? '지금은 승급할 수 없어요' : null);
  const canPress = !!promo && promo.canPromote && offeredNow && !inBattle;

  return (
    <div role="group" aria-label={`${unit.name} 직업`} className="flex flex-col gap-1 text-sm">
      <p className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold">{view.name}</span>
        <span className="text-xs text-neutral-400">{view.tierText}</span>
      </p>
      {!promo ? (
        <p className="text-xs text-neutral-400">
          {view.tier >= view.maxTier ? '더 올릴 단계가 없어요' : '이 라인의 끝이에요'}
        </p>
      ) : (
        <>
          <p className="text-xs text-neutral-300">다음: {promo.toName}</p>
          {promo.conditions.length > 0 && (
            <ul aria-label={`${unit.name} 승급 조건`} className="flex flex-col gap-1">
              {promo.conditions.map((r) => (
                <li key={r.id} className="flex flex-col gap-0.5">
                  <p className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="text-neutral-300">{r.label}</span>
                    <span
                      className={`tabular-nums ${r.met ? 'text-emerald-300' : 'text-neutral-400'}`}
                    >
                      {r.text}
                      <span className="sr-only">{r.met ? ' · 충족' : ' · 모자람'}</span>
                    </span>
                  </p>
                  {r.ratio !== undefined && (
                    <div
                      role="progressbar"
                      aria-label={`${r.label} 진행`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={Math.round(r.ratio * 100)}
                      aria-valuetext={r.text}
                      className="h-1.5 w-full overflow-hidden rounded bg-neutral-800"
                    >
                      <div
                        className={`h-full ${r.met ? 'bg-emerald-400' : 'bg-amber-400'}`}
                        style={{ width: `${Math.round(r.ratio * 100)}%` }}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
          {!asking && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canPress || pending}
                aria-describedby={canPress ? undefined : `promote-${unit.id}-reason`}
                onClick={() => setAsking(true)}
                className="min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50"
              >
                승급<span className="sr-only"> {unit.name}</span>
              </button>
              {!canPress && (
                <p id={`promote-${unit.id}-reason`} className="text-xs text-neutral-400">
                  {inBattle
                    ? '전투 중에는 승급할 수 없어요'
                    : (reason ?? '지금은 승급할 수 없어요')}
                </p>
              )}
            </div>
          )}
          {asking && (
            <div
              role="group"
              aria-label={`${unit.name} 승급 확인`}
              className="flex flex-col gap-2 rounded border border-amber-300/60 bg-neutral-900 p-2"
            >
              <p>
                {unit.name}: {view.name} → {promo.toName}
              </p>
              <p className="text-amber-200">한 번 승급하면 되돌릴 수 없습니다.</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    submit({ action_id: 'promote_unit', target_id: String(unit.id) }, () =>
                      setAsking(false),
                    )
                  }
                  className="min-h-11 flex-1 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
                >
                  {promo.toName} 승급 확정
                </button>
                <button type="button" onClick={() => setAsking(false)} className="min-h-11 px-3">
                  취소
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {rejection && (
        <p role="alert" className="text-red-300">
          {rejection}
        </p>
      )}
    </div>
  );
}
