import { QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { createQueryClient } from '@/app/queryClient';
import { createHttpApi } from '@/infrastructure/http/api';
import { ApiContext } from '@/ui/hooks/apiContext';

/** Test wrapper: real HTTP adapter against the MSW mock server, fresh query cache, no retries. */
export function createWrapper() {
  const queryClient = createQueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const api = createHttpApi('dev');
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ApiContext value={api}>{children}</ApiContext>
      </QueryClientProvider>
    );
  }
  return { Wrapper, queryClient, api };
}
