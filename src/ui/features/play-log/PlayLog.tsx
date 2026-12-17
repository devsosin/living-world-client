import { useMemo } from 'react';
import type { WorldEvent } from '@/domain/events';
import { groupLog } from '@/domain/logGroups';
import { isSpecialEvent } from '@/domain/specialEvents';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { CatchUpCard } from './CatchUpCard';
import { PausedMoveCard } from './PausedMoveCard';
import { BattleSummaryEntry } from './BattleSummaryEntry';
import { GrowthSummaryEntry } from './GrowthSummaryEntry';
import { UpkeepSummaryEntry } from './UpkeepSummaryEntry';
import { TradeSummaryEntry } from './TradeSummaryEntry';
import { AiDegradedNote } from './AiDegradedNote';
import { LogEntry } from './LogEntry';
import { SpecialEventBanner } from './SpecialEventBanner';
import { useSpecialEvents } from './useSpecialEvents';
import { useStickToBottom } from './useStickToBottom';

/** Scene log of server-confirmed events. Text is the server template; nothing is added locally. */
export function PlayLog({ className }: { className?: string }) {
  const log = useEventLog();
  const dismissed = useUiStore((s) => s.dismissedCatchUp);
  const dismiss = useUiStore((s) => s.dismissCatchUp);
  // The newest summary the player has not closed is pinned on top; the rest stay in the history.
  const pinned = log.findLast(
    (e): e is Extract<WorldEvent, { kind: 'catch_up_completed' }> =>
      e.kind === 'catch_up_completed',
  );
  const card = pinned && pinned.seq > dismissed ? pinned : undefined;
  const special = useSpecialEvents();
  const items = useSnapshot().data?.catalog?.items;
  // A special event's line appears when its card folds into it, not before.
  // Events with empty text (move_started, move_cancelled …) are silent: not a log line.
  // Running auto-training progress lines carry hit counts: training is not shown (the place card has a one-line status).
  const events = log.filter(
    (e) =>
      e !== card &&
      e.text !== '' &&
      !special.pending.has(e.seq) &&
      !(e.kind === 'training_progress' && e.payload.stopped === undefined),
  );
  const rows = useMemo(() => groupLog(events, (e) => isSpecialEvent(e, items)), [events, items]);
  const { ref, onScroll } = useStickToBottom(rows.length);
  const setRecordsOpen = useUiStore((s) => s.setRecordsOpen);
  return (
    <section
      aria-label="플레이 로그"
      className={`relative flex min-h-0 flex-col ${className ?? ''}`}
    >
      <PausedMoveCard />
      {card && <CatchUpCard catchUp={card.payload} onDismiss={() => dismiss(card.seq)} />}
      {special.current && (
        <SpecialEventBanner
          key={special.current.seq}
          event={special.current}
          phase={special.phase}
          onDismiss={special.dismiss}
        />
      )}
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        className={`min-h-0 flex-1 overflow-y-auto px-3 pb-16 ${card ? 'pt-2' : 'pt-3 lg:pt-10'}`}
      >
        <AiDegradedNote />
        <button
          type="button"
          onClick={() => setRecordsOpen(true)}
          className="mb-2 min-h-9 rounded border border-neutral-600 px-2 text-xs text-neutral-300 hover:bg-neutral-800"
        >
          지난 전투 기록
        </button>
        {events.length === 0 && special.pending.size === 0 ? (
          card ? null : (
            <p className="text-neutral-500">아직 기록이 없습니다. 행동을 골라 보세요.</p>
          )
        ) : (
          <ol role="log" aria-label="이벤트 기록" aria-live="polite" className="text-sm">
            {rows.map((r) =>
              r.type === 'battle' ? (
                <BattleSummaryEntry key={r.key} row={r} />
              ) : r.type === 'trade' ? (
                <TradeSummaryEntry key={r.key} events={r.events} />
              ) : r.type === 'upkeep' ? (
                <UpkeepSummaryEntry key={r.key} settled={r.settled} events={r.events} />
              ) : r.type === 'growth' ? (
                <GrowthSummaryEntry key={r.key} events={r.events} />
              ) : (
                <LogEntry key={r.key} event={r.event} special={isSpecialEvent(r.event, items)} />
              ),
            )}
          </ol>
        )}
      </div>
    </section>
  );
}
