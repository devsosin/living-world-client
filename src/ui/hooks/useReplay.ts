import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useApi } from './apiContext';

/** One stored battle. Records never change once written, so it is fetched once and kept. */
export function useBattleReplay(battleId: number | null) {
  const api = useApi();
  return useQuery({
    queryKey: ['battle-replay', battleId],
    queryFn: () => api.getBattleReplay(battleId!),
    enabled: battleId !== null,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
    retry: false,
  });
}

/** The character's stored battles, newest first, paged by `next_before`. */
export function useBattleRecords(characterId: number | string | undefined, enabled: boolean) {
  const api = useApi();
  return useInfiniteQuery({
    queryKey: ['battle-records', characterId],
    queryFn: ({ pageParam }) =>
      api.getBattleRecords(
        characterId!,
        pageParam === null ? { limit: 20 } : { limit: 20, before: pageParam },
      ),
    initialPageParam: null as number | null,
    getNextPageParam: (last) => last.next_before ?? undefined,
    enabled: enabled && characterId !== undefined,
  });
}
