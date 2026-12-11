import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiContext } from '@/ui/hooks/apiContext';
import { AppShell } from '@/ui/layout/AppShell';
import { createServices } from './composition';

const queryClient = new QueryClient();
const services = createServices();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ApiContext value={services.api}>
        <AppShell />
      </ApiContext>
    </QueryClientProvider>
  );
}
