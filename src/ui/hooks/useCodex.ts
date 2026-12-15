import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { CodexTableId } from '@/domain/codex';
import { useApi } from './apiContext';
import { useSnapshot } from './useSnapshot';

/**
 * Codex reads. The cache key carries the snapshot's `codex_rev`, so a new discovery (the server bumps
 * it) reads the lists again; without it (old server) the lists refresh on focus/mount.
 */
export function useCodexIndex() {
  const api = useApi();
  const rev = useSnapshot().data?.codex_rev;
  return useQuery({
    queryKey: ['codex', 'index', rev ?? null],
    queryFn: () => api.getCodexIndex(),
    placeholderData: keepPreviousData,
  });
}

export function useCodexTable(table: CodexTableId) {
  const api = useApi();
  const rev = useSnapshot().data?.codex_rev;
  return useQuery({
    queryKey: ['codex', 'table', table, rev ?? null],
    queryFn: () => api.getCodexTable(table),
    placeholderData: keepPreviousData,
  });
}
