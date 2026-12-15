import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AssetsPort } from '@/application/ports';
import { AssetsContext } from './assetsContext';

/** Loads the static art manifest once. Not game state: no refetch, no retry on a missing file. */
export function AssetsProvider({ port, children }: { port: AssetsPort; children: ReactNode }) {
  const { data } = useQuery({
    queryKey: ['assets-manifest'],
    queryFn: () => port.getManifest(),
    staleTime: Infinity,
    retry: false,
  });
  return <AssetsContext value={data ?? null}>{children}</AssetsContext>;
}
