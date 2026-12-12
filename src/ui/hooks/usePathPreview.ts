import { useQuery } from '@tanstack/react-query';
import type { MapPoint } from '@/domain/map';
import { useApi } from './apiContext';

/**
 * Server path to `target` (read-only, so it can be re-asked freely). Keyed by the target and the
 * state version the path starts from: a new target cancels the in-flight request (abort signal)
 * and a state change refetches. An error such as `UNREACHABLE` is not retried; its `message`
 * is the server's reason.
 */
export function usePathPreview(target: MapPoint | null, stateVersion: number) {
  const api = useApi();
  return useQuery({
    queryKey: ['path-preview', target?.x, target?.y, stateVersion],
    queryFn: ({ signal }) => {
      if (!target) throw new Error('No target');
      return api.previewPath(target, signal);
    },
    enabled: target !== null,
    retry: false,
    gcTime: 0,
  });
}
