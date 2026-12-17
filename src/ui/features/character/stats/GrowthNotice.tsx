import { useState } from 'react';
import type { WorldEvent } from '@/domain/events';
import { changeLines } from '@/domain/statView';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

const GROWTH = new Set(['stat_trained', 'stat_allocated', 'passive_level_up']);
const SHOWN = 3;

/**
 * 수련·단련 알림: a training +1 or a passive tier that happened while the player is here. Events
 * from before the page opened (history reload) are not announced again. The wording is the
 * server's `text`; "확인" only hides the line, it changes no state.
 */
export function GrowthNotice({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const log = useEventLog();
  const [baseline, setBaseline] = useState<number | null>(null);
  const [dismissed, setDismissed] = useState(0);
  if (data && baseline === null) setBaseline(data.seq);
  const from = Math.max(dismissed, baseline ?? Number.POSITIVE_INFINITY);
  const fresh = log.filter((e: WorldEvent) => GROWTH.has(e.kind) && e.seq > from);
  if (fresh.length === 0) return null;
  const shown = fresh.slice(-SHOWN);
  const hidden = fresh.length - shown.length;
  return (
    <div
      role="status"
      className={`flex shrink-0 items-center gap-2 border-b border-emerald-300/40 bg-emerald-950/30 px-3 py-1 text-sm ${className ?? ''}`}
    >
      <ul className="min-w-0 flex-1 text-emerald-100">
        {shown.map((e) => (
          <li key={e.seq} className="break-words">
            {e.text}
            {(e.kind === 'stat_allocated' || e.kind === 'stat_trained') && (
              <ul aria-label="바뀐 능력치" className="text-xs text-emerald-200 tabular-nums">
                {changeLines(e.payload.changes).map((l) => (
                  <li key={l.id}>{l.text}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
        {hidden > 0 && <li className="text-neutral-300">외 {hidden}건</li>}
      </ul>
      <button
        type="button"
        onClick={() => setDismissed(fresh[fresh.length - 1]!.seq)}
        className="min-h-11 shrink-0 rounded border border-emerald-300/70 px-3 font-semibold hover:bg-neutral-800"
      >
        확인
      </button>
    </div>
  );
}
