import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { secondsLeft } from '@/domain/partyView';
import { useNow } from './useNow';
import { SNAPSHOT_KEY, useSnapshot } from './useSnapshot';

/**
 * Whole seconds until a server real-time deadline (`expires_at_ms`), read against the snapshot's
 * clock. At zero the snapshot is read again once, so the entry disappears when the server drops it
 * (the expiry event does the same on a live socket). Display only: the server decides.
 */
export function useCountdown(expiresAtMs: number): number {
  const { data, dataUpdatedAt } = useSnapshot();
  const queryClient = useQueryClient();
  const now = useNow(1000);
  const left = data ? secondsLeft(expiresAtMs, data.clock, dataUpdatedAt, now) : 0;
  const expired = data !== undefined && left === 0;
  useEffect(() => {
    if (expired) void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
  }, [expired, queryClient]);
  return left;
}
