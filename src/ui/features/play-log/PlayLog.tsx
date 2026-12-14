import type { WorldEvent } from '@/domain/events';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { CatchUpCard } from './CatchUpCard';
import { PausedMoveCard } from './PausedMoveCard';
import { LogEntry } from './LogEntry';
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
  const events = card ? log.filter((e) => e !== card) : log;
  const { ref, onScroll } = useStickToBottom(events.length);
  return (
    <section aria-label="플레이 로그" className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <PausedMoveCard />
      {card && <CatchUpCard catchUp={card.payload} onDismiss={() => dismiss(card.seq)} />}
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        className={`min-h-0 flex-1 overflow-y-auto px-3 pb-16 ${card ? 'pt-2' : 'pt-3 lg:pt-10'}`}
      >
        {events.length === 0 ? (
          card ? null : (
            <p className="text-neutral-500">아직 기록이 없습니다. 행동을 골라 보세요.</p>
          )
        ) : (
          <ol role="log" aria-label="이벤트 기록" aria-live="polite" className="text-sm">
            {events.map((e) => (
              <LogEntry key={e.seq} event={e} />
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
