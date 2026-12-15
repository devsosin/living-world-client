import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiContext } from '@/ui/hooks/apiContext';
import { AssetsProvider } from '@/ui/hooks/AssetsProvider';
import { AppShell } from '@/ui/layout/AppShell';
import { RealtimeContext } from '@/ui/hooks/realtimeContext';
import { createServices } from './composition';

const queryClient = new QueryClient();
const services = createServices();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext value={services.api}>
        <RealtimeContext value={services.createRealtime}>
          <AssetsProvider port={services.assets}>
            <AppShell />
          </AssetsProvider>
        </RealtimeContext>
      </ApiContext>
    </QueryClientProvider>
  );
}
