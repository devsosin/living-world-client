import { lazy, Suspense, useContext, useState } from 'react';
import { AccountContext } from '@/ui/hooks/accountContext';

const AccountSheet = lazy(() =>
  import('./AccountSheet').then((m) => ({ default: m.AccountSheet })),
);

/** "계정" entry of the character tab. Renders nothing without accounts (pre-account server). */
export function AccountSettings() {
  const services = useContext(AccountContext);
  const [open, setOpen] = useState(false);
  if (!services) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-11 self-start rounded border border-neutral-600 px-3 text-sm text-neutral-300 hover:bg-neutral-800"
      >
        계정
      </button>
      {open && (
        <Suspense fallback={null}>
          <AccountSheet onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
