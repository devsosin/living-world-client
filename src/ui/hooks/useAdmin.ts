import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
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
  refetchMs = 15_000,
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

/** An admin operation. The screen changes only after the server answered and the reads were refreshed. */
export function useAdminMutation<A, R>(run: (admin: AdminPort, arg: A) => Promise<R>) {
  const { admin } = useAdminServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (arg: A) => run(admin, arg),
    onSettled: () => queryClient.invalidateQueries({ queryKey: [ADMIN_KEY] }),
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
