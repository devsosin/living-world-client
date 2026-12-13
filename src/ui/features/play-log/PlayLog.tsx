import { useEventLog } from '@/ui/hooks/useEventLog';
import { LogEntry } from './LogEntry';
import { useStickToBottom } from './useStickToBottom';

/** Scene log of server-confirmed events. Text is the server template; nothing is added locally. */
export function PlayLog({ className }: { className?: string }) {
  const events = useEventLog();
  const { ref, onScroll } = useStickToBottom(events.length);
  return (
    <section aria-label="플레이 로그" className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <div
        ref={ref}
        onScroll={onScroll}
        tabIndex={0}
        className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-16 md:pt-10"
      >
        {events.length === 0 ? (
          <p className="text-neutral-500">아직 기록이 없습니다. 행동을 골라 보세요.</p>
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
