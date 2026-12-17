import { useQuery } from '@tanstack/react-query';
import { useApi } from './apiContext';

/**
 * The server's "what would +1 do" for every stat (design/33), read-only. Keyed by the state
 * version it was computed at, so a confirmed allocation or level up refetches it; the client
 * never computes the effect itself.
 */
export function useAllocationPreview(stateVersion: number, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: ['allocation-preview', stateVersion],
    queryFn: ({ signal }) => api.getAllocationPreview(signal),
    enabled,
    retry: false,
    gcTime: 0,
  });
}
