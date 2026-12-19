import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { ApiError } from '@/application/errors';
import type { AdminPort } from '@/application/ports';
import { useAdminServices } from './adminContext';

/** All admin cache keys start with this, so one call drops them all (logout, rejected token). */
export const ADMIN_KEY = 'admin';

/** The token of this tab, or `null` (then the login shows). */
export function useAdminToken(): string | null {
  const { session } = useAdminServices();
  return useSyncExternalStore(session.subscribe, session.getToken);
}

/** True when the server no longer takes the token: the screen goes back to the login. */
const isRejectedToken = (error: unknown) => error instanceof ApiError && error.status === 401;

/** An admin read: refreshed on a slow poll, and a rejected token logs out instead of retrying. */
export function useAdminQuery<T>(
  key: QueryKey,
  read: (admin: AdminPort) => Promise<T>,
  refetchMs: number | false = 15_000,
): UseQueryResult<T> {
  const { admin, session } = useAdminServices();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: [ADMIN_KEY, ...key],
    queryFn: () => read(admin),
    refetchInterval: refetchMs,
    retry: (count, error) => !isRejectedToken(error) && count < 2,
  });
  const rejected = isRejectedToken(query.error);
  useEffect(() => {
    if (!rejected) return;
    session.clear();
    queryClient.removeQueries({ queryKey: [ADMIN_KEY] });
  }, [rejected, session, queryClient]);
  return query;
}

/**
 * An admin operation. The screen changes only after the server answered and the reads were refreshed:
 * those named in `refresh` (first key segment, e.g. `'audit'`), or all admin reads when omitted.
 */
export function useAdminMutation<A, R>(
  run: (admin: AdminPort, arg: A) => Promise<R>,
  refresh?: readonly string[],
) {
  const { admin } = useAdminServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (arg: A) => run(admin, arg),
    onSettled: () =>
      Promise.all(
        (refresh ?? [undefined]).map((part) =>
          queryClient.invalidateQueries({
            queryKey: part === undefined ? [ADMIN_KEY] : [ADMIN_KEY, part],
          }),
        ),
      ),
  });
}

/** Login/logout of the tab session. */
export function useAdminLogin() {
  const { admin, session } = useAdminServices();
  const queryClient = useQueryClient();
  return {
    /** Stores the token only when the server accepts it; throws `ApiError` otherwise. */
    async login(token: string) {
      await admin.verify(token);
      session.setToken(token);
    },
    logout() {
      session.clear();
      queryClient.removeQueries({ queryKey: [ADMIN_KEY] });
    },
  };
}

/** One page of a newest-first list: rows and the cursor of the next older page (`null` = the end). */
export interface AdminPage<E, C> {
  entries: E[];
  next: C | null;
}

/**
 * A newest-first list read page by page. The first page is an admin query on a slow poll, so
 * unchanged rows keep their identity (memoized rows do not re-render). "Load more" appends older pages
 * on demand; while any are loaded the poll stops (the head would shift under them) and `refresh` starts over.
 * `filters` is the query key: a change drops the loaded pages.
 */
export function useAdminPaged<E, C>(
  key: QueryKey,
  fetchPage: (admin: AdminPort, cursor: C | undefined) => Promise<AdminPage<E, C>>,
  pollMs = 10_000,
) {
  const { admin, session } = useAdminServices();
  const queryClient = useQueryClient();
  const scope = JSON.stringify(key);
  const [tail, setTail] = useState<{ scope: string; entries: E[]; next: C | null } | null>(null);
  const [loading, setLoading] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  const loaded = tail?.scope === scope ? tail : null;
  const head = useAdminQuery(key, (a) => fetchPage(a, undefined), loaded ? false : pollMs);
  const next = loaded ? loaded.next : (head.data?.next ?? null);

  const loadMore = useCallback(async () => {
    if (next === null || loading) return;
    setLoading(true);
    setMoreFailed(false);
    try {
      const page = await fetchPage(admin, next);
      setTail((prev) => {
        const base = prev?.scope === scope ? prev.entries : [];
        return { scope, entries: [...base, ...page.entries], next: page.next };
      });
    } catch (e) {
      if (isRejectedToken(e)) {
        session.clear();
        queryClient.removeQueries({ queryKey: [ADMIN_KEY] });
      } else setMoreFailed(true);
    } finally {
      setLoading(false);
    }
  }, [next, loading, fetchPage, admin, scope, session, queryClient]);

  const { refetch } = head;
  const refresh = useCallback(() => {
    setTail(null);
    setMoreFailed(false);
    void refetch();
  }, [refetch]);

  const entries = useMemo(
    () => (head.data ? [...head.data.entries, ...(loaded?.entries ?? [])] : []),
    [head.data, loaded],
  );
  return {
    entries,
    isPending: head.isPending,
    isError: head.isError,
    isSuccess: head.isSuccess,
    hasMore: next !== null,
    loading,
    moreFailed,
    /** Older pages are loaded, so the list no longer follows new rows by itself. */
    frozen: loaded !== null,
    loadMore,
    refresh,
  };
}
