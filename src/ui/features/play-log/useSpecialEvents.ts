import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WorldEvent } from '@/domain/events';
import { isSpecialEvent, SPECIAL_COLLAPSE_MS, specialShowMs } from '@/domain/specialEvents';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

export type SpecialPhase = 'show' | 'collapse';

export interface SpecialEvents {
  /** The card on screen (one at a time); the rest wait in `pending`. */
  current: WorldEvent | undefined;
  phase: SpecialPhase;
  /** `seq` of every special event whose card has not finished: its log line appears when it folds. */
  pending: ReadonlySet<number>;
  /** Fold the current card now (tap). */
  dismiss(): void;
}

/** `prefers-reduced-motion`: no fold animation, so the card is swapped for its line at once. */
function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Queue of highlight cards for special events that arrive while the screen is open (events up to
 * the first snapshot are history: a plain accented line, no card). One card at a time; each shows
 * for `specialShowMs`, then folds for `SPECIAL_COLLAPSE_MS` and is done. Display only: the events
 * are the server's, nothing here changes game state.
 */
export function useSpecialEvents(): SpecialEvents {
  const log = useEventLog();
  const { data } = useSnapshot();
  const [baseline, setBaseline] = useState<number | null>(null);
  const [finished, setFinished] = useState<ReadonlySet<number>>(new Set());
  const [phase, setPhase] = useState<SpecialPhase>('show');
  if (baseline === null && data) setBaseline(data.seq);
  const items = data?.catalog?.items;

  const queue = useMemo(
    () =>
      baseline === null
        ? []
        : log.filter((e) => e.seq > baseline && !finished.has(e.seq) && isSpecialEvent(e, items)),
    [log, baseline, finished, items],
  );
  const current = queue[0];
  const seq = current?.seq;
  const waiting = Math.max(queue.length - 1, 0);

  // Timing is decided once per card; later arrivals must not restart or shorten a card on screen.
  const [showMs, setShowMs] = useState(specialShowMs(0));
  const [lastSeq, setLastSeq] = useState<number>();
  if (seq !== lastSeq) {
    setLastSeq(seq);
    setPhase('show');
    setShowMs(specialShowMs(waiting));
  }

  useEffect(() => {
    if (seq === undefined || phase !== 'show') return;
    const id = setTimeout(() => setPhase('collapse'), showMs);
    return () => clearTimeout(id);
  }, [seq, phase, showMs]);

  useEffect(() => {
    if (seq === undefined || phase !== 'collapse') return;
    const done = () => setFinished((f) => new Set(f).add(seq));
    if (prefersReducedMotion()) {
      done();
      return;
    }
    const id = setTimeout(done, SPECIAL_COLLAPSE_MS);
    return () => clearTimeout(id);
  }, [seq, phase]);

  const dismiss = useCallback(() => setPhase('collapse'), []);
  const pending = useMemo(() => new Set(queue.map((e) => e.seq)), [queue]);
  return { current, phase, pending, dismiss };
}
