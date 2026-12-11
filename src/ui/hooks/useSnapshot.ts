import { useQuery } from '@tanstack/react-query';
import { useApi } from './apiContext';

export const SNAPSHOT_KEY = ['snapshot'] as const;

/** Safety net until the socket (client#2) pushes events: re-aligns the displayed game clock. */
const SNAPSHOT_REFRESH_MS = 30_000;

/** Server-confirmed world state. The only source of game state in the UI. */
export function useSnapshot() {
  const api = useApi();
  return useQuery({
    queryKey: SNAPSHOT_KEY,
    queryFn: () => api.getSnapshot(),
    refetchInterval: SNAPSHOT_REFRESH_MS,
  });
}
