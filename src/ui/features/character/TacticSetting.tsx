import { useState } from 'react';
import { TACTIC_LABELS } from '@/domain/actionView';
import { TACTICS } from '@/domain/army';
import type { WorldSnapshot } from '@/domain/snapshot';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

const button =
  'min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Current tactic preset and the entry to change it (moved here from the action rail). The
 * choice goes to the server as `set_tactic`; shown only while the server offers the action.
 */
export function TacticSetting({ snapshot }: { snapshot: WorldSnapshot }) {
  const [open, setOpen] = useState(false);
  const { submit, pending, rejection } = useGuardedSubmit();
  const offered = snapshot.available_actions.includes('set_tactic');
  return (
    <section aria-label="전술" className="flex flex-col gap-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <span>
          전술 <span className="text-neutral-300">{TACTIC_LABELS[snapshot.tactic]}</span>
        </span>
        {offered && !open && (
          <button type="button" className={button} onClick={() => setOpen(true)}>
            전술 설정
          </button>
        )}
      </div>
      {offered && open && (
        <div role="group" aria-label="전술 프리셋" className="flex flex-wrap items-center gap-2">
          {TACTICS.map((t) => (
            <button
              key={t}
              type="button"
              disabled={pending}
              aria-pressed={t === snapshot.tactic}
              className={button}
              onClick={() =>
                submit({ action_id: 'set_tactic', target_id: t }, () => setOpen(false))
              }
            >
              {TACTIC_LABELS[t]}
              {t === snapshot.tactic ? ' (현재)' : ''}
            </button>
          ))}
          <button
            type="button"
            className="min-h-11 rounded px-3 text-neutral-400 hover:bg-neutral-800"
            onClick={() => setOpen(false)}
          >
            닫기
          </button>
        </div>
      )}
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
