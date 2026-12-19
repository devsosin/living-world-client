import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { ApiError } from '@/application/errors';
import { useAccountServices } from './accountContext';

export const ME_KEY = ['me'] as const;

/** The device's session as three primitives (a token is only compared, never rendered). */
export function useSessionState() {
  const { session } = useAccountServices();
  const hasSession = useSyncExternalStore(session.subscribe, () => session.getToken() !== null);
  const rejected = useSyncExternalStore(session.subscribe, session.wasRejected);
  const pendingCode = useSyncExternalStore(session.subscribe, session.getPendingRecoveryCode);
  return { hasSession, rejected, pendingCode };
}

/** `GET /me`: which step of the entry the account is at. A 401 has already dropped the session (session fetch). */
export function useMe(enabled: boolean) {
  const { account } = useAccountServices();
  return useQuery({
    queryKey: ME_KEY,
    queryFn: () => account.getMe(),
    enabled,
    retry: (count, e) => !(e instanceof ApiError && e.status === 401) && count < 2,
    staleTime: 60_000,
  });
}

export function useCreateGuest() {
  const { account } = useAccountServices();
  return useMutation({ mutationFn: () => account.createGuest() });
}

export function useRecover() {
  const { account } = useAccountServices();
  return useMutation({ mutationFn: (code: string) => account.recover(code) });
}

export function useCreateCharacter() {
  const { account } = useAccountServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => account.createCharacter(name),
    // The server's answer (not a local guess) moves the flow on: reread `/me`.
    onSettled: () => queryClient.invalidateQueries({ queryKey: ME_KEY }),
  });
}

/** Leaves this device; every cached answer of the account goes with it. */
export function useLogout() {
  const { account } = useAccountServices();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => account.logout(),
    onSettled: () => queryClient.clear(),
  });
}
