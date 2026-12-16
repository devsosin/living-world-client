import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { aiActive, awaitsStaging, STAGING_MAX_ATTEMPTS } from '@/domain/ai';
import { mergeEvents } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { useApi } from './apiContext';
import { EVENT_LOG_KEY, HISTORY_LIMIT, useEventLog } from './useEventLog';
import { useSnapshot } from './useSnapshot';

/**
 * An AI staging text arrives after the event was broadcast and the server does not push it
 * (server #338 undecided: option C today). While the AI is on and not degraded, each snapshot
 * refresh re-reads the newest event page when the log holds a stageable event that is still
 * template text; `mergeEvents` overwrites by `seq`, so the late `staging` replaces the template.
 * Bounded per event (`STAGING_MAX_ATTEMPTS`). Read-only; a failure keeps the template.
 */
export function useStagingRefresh(): void {
  const api = useApi();
  const queryClient = useQueryClient();
  const { data: snapshot, dataUpdatedAt } = useSnapshot();
  const log = useEventLog();
  const attempts = useRef(new Map<number, number>());
  const logRef = useRef(log);
  useEffect(() => {
    logRef.current = log;
  }, [log]);
  const on = snapshot !== undefined && aiActive(snapshot);
  useEffect(() => {
    if (!on) return;
    const waiting = logRef.current.filter(
      (e) => awaitsStaging(e) && (attempts.current.get(e.seq) ?? 0) < STAGING_MAX_ATTEMPTS,
    );
    if (waiting.length === 0) return;
    for (const e of waiting) attempts.current.set(e.seq, (attempts.current.get(e.seq) ?? 0) + 1);
    api
      .getEvents({ limit: HISTORY_LIMIT })
      .then((page) =>
        queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, (cur = []) =>
          mergeEvents(cur, page.events),
        ),
      )
      .catch(() => undefined);
  }, [api, queryClient, on, dataUpdatedAt]);
}
