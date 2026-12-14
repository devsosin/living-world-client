import { useQuery } from '@tanstack/react-query';
import type { MapPoint } from '@/domain/map';
import type { MoveMode } from '@/domain/path';
import { useApi } from './apiContext';

/**
 * Server path to `target` (read-only, so it can be re-asked freely). Keyed by the target and the
 * state version the path starts from: a new target cancels the in-flight request (abort signal)
 * and a state change refetches. An error such as `UNREACHABLE` is not retried; its `message`
 * is the server's reason.
 */
export function usePathPreview(target: MapPoint | null, stateVersion: number, mode: MoveMode) {
  const api = useApi();
  return useQuery({
    queryKey: ['path-preview', target?.x, target?.y, mode, stateVersion],
    queryFn: ({ signal }) => {
      if (!target) throw new Error('No target');
      return api.previewPath(target, mode, signal);
    },
    enabled: target !== null,
    retry: false,
    gcTime: 0,
  });
}
