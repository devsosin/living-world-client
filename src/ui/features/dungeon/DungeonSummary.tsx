import { useEffect, useRef } from 'react';
import { outcomeKey, summaryView, type DungeonOutcome } from '@/domain/dungeonView';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * End of a run (`dungeon_cleared` / `dungeon_failed`): rooms, exp, gold, items, skill changes and
 * the cooldown. All numbers are the server's `summary`; the client only formats them.
 */
export function DungeonSummary({
  outcome,
  className,
}: {
  outcome: DungeonOutcome;
  className?: string;
}) {
  const { data, dataUpdatedAt } = useSnapshot();
  const dismiss = useUiStore((s) => s.dismissDungeonOutcome);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    true,
  );
  const v = summaryView(outcome, now, data?.catalog);
  return (
    <section
      role="dialog"
      aria-labelledby="dungeon-summary-title"
      className={`flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-4 ${className ?? ''}`}
    >
      <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg border border-neutral-500 bg-neutral-900 p-4 shadow-xl">
        <h2
          id="dungeon-summary-title"
          className={`text-xl font-bold ${v.cleared ? 'text-amber-200' : 'text-red-300'}`}
        >
          {v.title}
        </h2>
        <p className="text-sm text-neutral-300">{outcome.text}</p>
        {v.rows.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {v.rows.map((r) => (
              <div key={r.label} className="contents">
                <dt className="text-neutral-400">{r.label}</dt>
                <dd className="text-right tabular-nums">{r.value}</dd>
              </div>
            ))}
          </dl>
        )}
        <section aria-label="얻은 아이템">
          <h3 className="text-sm font-semibold">얻은 아이템</h3>
          {v.items.length > 0 ? (
            <ul className="text-sm">
              {v.items.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-neutral-400">없음</p>
          )}
        </section>
        {v.skills.length > 0 && (
          <section aria-label="스킬 변화">
            <h3 className="text-sm font-semibold">스킬 숙련</h3>
            <ul className="text-sm">
              {v.skills.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </section>
        )}
        {v.cooldown && <p className="text-sm text-neutral-300">{v.cooldown}</p>}
        {!v.cleared && (
          <p className="text-sm text-neutral-400">
            성문으로 후송됐다. 재입장 대기는 없고, 이미 받은 보상은 그대로다.
          </p>
        )}
        <button
          ref={button}
          type="button"
          onClick={() => dismiss(outcomeKey(outcome))}
          className="min-h-11 rounded border border-neutral-400 bg-neutral-800 px-4 hover:bg-neutral-700"
        >
          확인
        </button>
      </div>
    </section>
  );
}
