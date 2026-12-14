import { useState } from 'react';
import { CONTRIBUTION_AMOUNTS, CONTRIBUTION_HUNT_NOTE, CONTRIBUTION_OPTIONS } from '@/domain/world';
import type { Incident } from '@/domain/world';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

/**
 * 사건 개입: supply/scout contributions for one active event. Shown only when the server offers
 * `contribute_event`; progress changes only after the server confirms (snapshot refetch).
 */
export function ContributeControls({ incident }: { incident: Incident }) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const [amount, setAmount] = useState<number>(CONTRIBUTION_AMOUNTS[0]!);
  const mine = incident.my_contribution?.amount ?? 0;
  return (
    <div className="mt-1.5 flex flex-col gap-1 border-t border-neutral-700 pt-1.5 text-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-neutral-300">내 기여 {mine}</span>
        <label className="ml-auto flex items-center gap-1 text-neutral-400">
          양
          <select
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            disabled={pending}
            aria-label={`${incident.title} 기여량`}
            className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-1 text-sm text-neutral-100"
          >
            {CONTRIBUTION_AMOUNTS.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>
        {CONTRIBUTION_OPTIONS.map((o) => (
          <button
            key={o.kind}
            type="button"
            disabled={pending}
            onClick={() =>
              submit({
                action_id: 'contribute_event',
                target_id: incident.id,
                kind: o.kind,
                amount,
              })
            }
            aria-label={`${incident.title} ${o.label}`}
            className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50"
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="text-neutral-400">{CONTRIBUTION_HUNT_NOTE}</p>
      {pending && (
        <p role="status" className="text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </div>
  );
}
