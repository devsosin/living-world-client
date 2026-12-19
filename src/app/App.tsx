import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';
import { isAdminPath } from '@/domain/admin';
import { AccountGate } from '@/ui/features/account/AccountGate';
import { AccountContext } from '@/ui/hooks/accountContext';
import { AdminContext } from '@/ui/hooks/adminContext';
import { ApiContext } from '@/ui/hooks/apiContext';
import { AssetsProvider } from '@/ui/hooks/AssetsProvider';
import { AppShell } from '@/ui/layout/AppShell';
import { RealtimeContext } from '@/ui/hooks/realtimeContext';
import type { Services } from './composition';
import { createQueryClient } from './queryClient';

// A separate chunk: players never download the operations screen.
const AdminApp = lazy(() =>
  import('@/ui/features/admin/AdminApp').then((m) => ({ default: m.AdminApp })),
);

const queryClient = createQueryClient();
export function App({ services }: { services: Services }) {
  const admin = isAdminPath(location.pathname);
  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext value={services.api}>
        {admin ? (
          <AdminContext value={{ admin: services.admin, session: services.adminSession }}>
            <Suspense fallback={null}>
              <AdminApp />
            </Suspense>
          </AdminContext>
        ) : (
          <AccountContext value={services.accounts}>
            <Entry gated={services.accounts !== null}>
              <RealtimeContext value={services.createRealtime}>
                <AssetsProvider port={services.assets}>
                  <AppShell />
                </AssetsProvider>
              </RealtimeContext>
            </Entry>
          </AccountContext>
        )}
      </ApiContext>
    </QueryClientProvider>
  );
}

/** With accounts, the game mounts only after the entry flow (guest account, character); without, straight in. */
function Entry({ gated, children }: { gated: boolean; children: ReactNode }) {
  return gated ? <AccountGate>{children}</AccountGate> : children;
}
