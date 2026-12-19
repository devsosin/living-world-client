import { lazy, Suspense, useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { entryStep } from '@/domain/account';
import { useMe, useSessionState } from '@/ui/hooks/useAccount';

// Returning players with a character never download the entry screens.
const EntryStep = lazy(() => import('./EntryStep').then((m) => ({ default: m.EntryStep })));

/**
 * Entry flow in front of the game: guest account → recovery code (shown once) → character name → world.
 * Everything is derived from the session on this device and the server's `/me`, so a reload lands on the
 * same step. The game below mounts only at `play`: its first-run guide cards (CLT-376) therefore start
 * after the character exists, never on top of the entry screens.
 */
export function AccountGate({ children }: { children: ReactNode }) {
  const { hasSession, rejected, pendingCode } = useSessionState();
  const me = useMe(hasSession);
  const step = entryStep({
    hasSession,
    rejected,
    pendingCode: pendingCode !== null,
    me: me.data ?? null,
  });
  const queryClient = useQueryClient();
  useEffect(() => {
    // No session: nothing cached may outlive the account (snapshot, log, me).
    if (!hasSession) queryClient.clear();
  }, [hasSession, queryClient]);

  if (step === 'play') return <>{children}</>;
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6 text-neutral-400">
          불러오는 중…
        </p>
      }
    >
      <EntryStep step={step} meFailed={me.isError} onRetryMe={() => void me.refetch()} />
    </Suspense>
  );
}
