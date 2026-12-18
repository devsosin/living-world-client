import { useAdminToken } from '@/ui/hooks/useAdmin';
import { AdminDashboard } from './AdminDashboard';
import { AdminLogin } from './AdminLogin';

/** Root of `/admin`: token entry until the server accepts one, then the sections. Loaded lazily (see `app/App.tsx`). */
export function AdminApp() {
  const token = useAdminToken();
  return (
    <main className="min-h-dvh bg-neutral-900 text-neutral-100">
      {token ? <AdminDashboard /> : <AdminLogin />}
    </main>
  );
}
