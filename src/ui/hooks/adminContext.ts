import { createContext, useContext } from 'react';
import type { AdminPort, AdminSessionPort } from '@/application/ports';

export interface AdminServices {
  admin: AdminPort;
  session: AdminSessionPort;
}

/** Provided by the composition root; only the lazily loaded `/admin` screen reads it. */
export const AdminContext = createContext<AdminServices | null>(null);

export function useAdminServices(): AdminServices {
  const services = useContext(AdminContext);
  if (!services) throw new Error('AdminContext is missing: wrap the tree in <AdminContext value>');
  return services;
}
