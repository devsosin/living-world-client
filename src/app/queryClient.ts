import { MutationCache, QueryClient, type QueryClientConfig } from '@tanstack/react-query';
import { isWorldPaused } from '@/application/worldPause';
import { worldPauseStore } from '@/state/worldPauseStore';

/**
 * The one query client. Any mutation the server refuses with `WORLD_PAUSED` (an action, a chat line)
 * flips the pause note once, so every send button and the notice follow without each caller handling it.
 */
export function createQueryClient(config: QueryClientConfig = {}): QueryClient {
  return new QueryClient({
    ...config,
    mutationCache: new MutationCache({
      onError: (error) => {
        if (isWorldPaused(error)) worldPauseStore.getState().setPaused(true);
      },
    }),
  });
}
