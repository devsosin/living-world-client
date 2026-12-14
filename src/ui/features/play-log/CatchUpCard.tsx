import { catchUpLines, formatAway } from '@/domain/eventLog';
import type { CatchUp } from '@/domain/events';

/**
 * "자리를 비운 동안" summary: the server's highlights (never recomputed here), most important
 * first. Unknown highlight kinds are shown by their `text` like any other line.
 */
export function CatchUpCard({ catchUp, onDismiss }: { catchUp: CatchUp; onDismiss(): void }) {
  const lines = catchUpLines(catchUp);
  const omitted = catchUp.omitted ?? 0;
  return (
    <section
      aria-label="자리를 비운 동안"
      className="mx-3 mt-3 max-h-[40%] shrink-0 overflow-y-auto rounded border border-amber-700 bg-neutral-800 p-3 text-sm lg:mt-10"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-semibold text-amber-300">
          자리를 비운 동안 (게임 시간 {formatAway(catchUp.away_game_seconds)})
        </h3>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="요약 닫기"
          className="-m-2 shrink-0 p-2 text-neutral-400 hover:text-neutral-100"
        >
          ✕
        </button>
      </div>
      {lines.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-neutral-200">
          {lines.map((h, i) => (
            <li key={`${h.seq ?? 'x'}-${i}`}>{h.text}</li>
          ))}
        </ul>
      )}
      {omitted > 0 && <p className="mt-2 text-xs text-neutral-400">외 {omitted}건</p>}
    </section>
  );
}
