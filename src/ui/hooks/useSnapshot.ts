import { useQuery } from '@tanstack/react-query';
import { useApi } from './apiContext';

export const SNAPSHOT_KEY = ['snapshot'] as const;

/** Server-confirmed world state. The only source of game state in the UI. */
export function useSnapshot() {
  const api = useApi();
  return useQuery({ queryKey: SNAPSHOT_KEY, queryFn: () => api.getSnapshot() });
}
