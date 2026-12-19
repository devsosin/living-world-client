import { createContext, useContext } from 'react';
import type { AccountPort, PlayerSessionPort } from '@/application/ports';

export interface AccountServices {
  account: AccountPort;
  session: PlayerSessionPort;
}

/** Provided by the composition root only when accounts are on; absent = the pre-account contract. */
export const AccountContext = createContext<AccountServices | null>(null);

export function useAccountServices(): AccountServices {
  const services = useContext(AccountContext);
  if (!services)
    throw new Error('AccountContext is missing: wrap the tree in <AccountContext value>');
  return services;
}
