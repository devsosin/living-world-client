import { createContext, useContext } from 'react';
import type { ApiPort } from '@/application/ports';

/** The composition root provides the `ApiPort`; UI never builds adapters. */
export const ApiContext = createContext<ApiPort | null>(null);

export function useApi(): ApiPort {
  const api = useContext(ApiContext);
  if (!api) throw new Error('ApiContext is missing: wrap the tree in <ApiContext value={api}>');
  return api;
}
