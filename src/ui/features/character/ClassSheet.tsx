import { JobIcon } from '@/ui/common/JobIcon';
import { useState } from 'react';
import { actionLabel } from '@/domain/actionView';
import {
  classCandidates,
  classOffers,
  lockedClassOffers,
  offerSourceLabel,
} from '@/domain/dialogue';
import { jobLabel } from '@/domain/labels';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

/**
 * Current class and, only when the server lists `class_options`, the classes that can be taken
 * now. Locked classes are not named anywhere (D-029): `locked_class_offers` are drawn as "???" with a
 * lock, not clickable and never an action target. Confirming is a separate step because the
 * choice cannot be undone.
 */
export function ClassSheet() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [pickedJob, setPicked] = useState<string | null>(null);
  if (!data) return null;
  const { character: c, available_actions: offered } = data;
  const actionId = c.job === 'adventurer' ? 'choose_class' : 'advance_class';
  // Open offers have no time limit: they stay listed until the server withdraws them, even while
  // the confirm is not possible right now (the button is then disabled with a note).
  const canChoose = offered.includes(actionId);
  const options = classCandidates(canChoose ? c.class_options : [], classOffers(data));
  const locked = lockedClassOffers(data);
  // A withdrawn offer (or a class no longer listed) cannot stay picked.
  const picked = options.some((o) => o.job === pickedJob) ? pickedJob : null;

  return (
    <section aria-label="직업" className="flex flex-col gap-2">
      <p>
        현재 직업 <strong>{jobLabel(c.job)}</strong>
      </p>
      {options.length === 0 ? (
        <p className="text-sm text-neutral-400">지금은 새로 열린 길이 없다.</p>
      ) : (
        <>
          <p className="text-sm text-neutral-300">
            {c.job === 'adventurer'
              ? '걸어온 길이 하나의 직업으로 이어진다. 한 번 고르면 되돌릴 수 없다.'
              : '지금의 길을 넓힐 수 있다. 되돌릴 수 없다.'}
          </p>
          <ul aria-label="선택할 수 있는 직업" className="flex flex-col gap-2">
            {options.map((o) => (
              <li key={o.job}>
                <button
                  type="button"
                  aria-pressed={picked === o.job}
                  onClick={() => setPicked(o.job)}
                  className={`min-h-11 w-full rounded border px-3 text-left ${picked === o.job ? 'border-amber-300 bg-neutral-700' : 'border-neutral-600'}`}
                >
                  <JobIcon job={o.job} /> {jobLabel(o.job)}
                  {o.offer && (
                    <span className="block text-xs text-amber-200">
                      {offerSourceLabel(o.offer.source)}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
          {!canChoose && (
            <p className="text-sm text-neutral-400">
              지금은 고를 수 없어요. 제안은 시간이 지나도 사라지지 않아요.
            </p>
          )}
          {picked && (
            <div role="group" aria-label={`${jobLabel(picked)} 확인`} className="flex gap-2">
              <button
                type="button"
                disabled={pending || !canChoose}
                onClick={() =>
                  submit({ action_id: actionId, target_id: picked }, () => setPicked(null))
                }
                className="min-h-11 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
              >
                {jobLabel(picked)}의 길로 {actionLabel(actionId)} 확정
              </button>
              <button type="button" onClick={() => setPicked(null)} className="min-h-11 px-3">
                취소
              </button>
            </div>
          )}
        </>
      )}
      {locked.length > 0 && (
        <ul aria-label="아직 열리지 않은 직업" className="flex flex-col gap-2">
          {locked.map((l) => (
            <li
              key={l.offer_id}
              className="flex min-h-11 items-center gap-2 rounded border border-dashed border-neutral-700 px-3 text-neutral-400"
            >
              <span aria-hidden="true">🔒</span>
              <span aria-label="잠긴 직업">{l.name}</span>
            </li>
          ))}
        </ul>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
