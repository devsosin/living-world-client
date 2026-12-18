import type { AdminSessionPort } from '@/application/ports';

const KEY = 'lw.admin.token';

/**
 * The admin token for this tab, in session storage (cleared when the tab closes). Where storage is
 * unavailable (private mode, blocked) it falls back to memory, so login still works for the page's life.
 */
export function createAdminSession(
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null = browserStorage(),
): AdminSessionPort {
  let memory: string | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    getToken() {
      try {
        return storage?.getItem(KEY) ?? memory;
      } catch {
        return memory;
      }
    },
    setToken(token) {
      memory = token;
      try {
        storage?.setItem(KEY, token);
      } catch {
        // memory copy above still serves this page
      }
      emit();
    },
    clear() {
      memory = null;
      try {
        storage?.removeItem(KEY);
      } catch {
        // nothing stored to remove
      }
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

function browserStorage(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null;
  } catch {
    return null;
  }
}
