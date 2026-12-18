import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { isAdminPath } from '@/domain/admin';
import { AdminContext } from '@/ui/hooks/adminContext';
import { ApiContext } from '@/ui/hooks/apiContext';
import { AssetsProvider } from '@/ui/hooks/AssetsProvider';
import { AppShell } from '@/ui/layout/AppShell';
import { RealtimeContext } from '@/ui/hooks/realtimeContext';
import type { Services } from './composition';

// A separate chunk: players never download the operations screen.
const AdminApp = lazy(() =>
  import('@/ui/features/admin/AdminApp').then((m) => ({ default: m.AdminApp })),
);

const queryClient = new QueryClient();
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
          <RealtimeContext value={services.createRealtime}>
            <AssetsProvider port={services.assets}>
              <AppShell />
            </AssetsProvider>
          </RealtimeContext>
        )}
      </ApiContext>
    </QueryClientProvider>
  );
}
