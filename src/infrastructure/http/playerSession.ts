import type { PlayerSessionPort } from '@/application/ports';
import type { Session } from '@/domain/account';

const SESSION_KEY = 'lw.session';
const PENDING_CODE_KEY = 'lw.pending-recovery-code';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/**
 * The player's session in local storage (survives a closed tab; the server keeps it alive 30 days from
 * last use). The recovery code waiting to be confirmed goes to session storage: a reload keeps it, a
 * closed tab does not leave a long-lived secret behind. Where storage is blocked it falls back to memory.
 */
export function createPlayerSession(
  persistent: Store | null = browserStorage('localStorage'),
  transient: Store | null = browserStorage('sessionStorage'),
): PlayerSessionPort {
  let memory: Session | null = null;
  let memoryCode: string | null = null;
  let rejected = false;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());

  const readSession = (): Session | null => {
    try {
      const raw = persistent?.getItem(SESSION_KEY);
      if (!raw) return persistent ? null : memory;
      const v: unknown = JSON.parse(raw);
      return isSession(v) ? v : memory;
    } catch {
      return memory;
    }
  };
  const setPendingRecoveryCode = (code: string | null) => {
    memoryCode = code;
    try {
      if (code === null) transient?.removeItem(PENDING_CODE_KEY);
      else transient?.setItem(PENDING_CODE_KEY, code);
    } catch {
      // memory copy
    }
    emit();
  };
  return {
    getToken: () => readSession()?.token ?? null,
    setSession(session) {
      memory = session;
      rejected = false;
      try {
        persistent?.setItem(SESSION_KEY, JSON.stringify(session));
      } catch {
        // the memory copy serves this page
      }
      emit();
    },
    clear(reason = 'logout') {
      if (readSession() === null) return;
      memory = null;
      rejected = reason === 'expired';
      try {
        persistent?.removeItem(SESSION_KEY);
      } catch {
        // nothing stored to remove
      }
      setPendingRecoveryCode(null);
    },
    wasRejected: () => rejected,
    getPendingRecoveryCode() {
      try {
        return transient?.getItem(PENDING_CODE_KEY) ?? memoryCode;
      } catch {
        return memoryCode;
      }
    },
    setPendingRecoveryCode,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

const isSession = (v: unknown): v is Session =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as Session).token === 'string' &&
  typeof (v as Session).expiresAtMs === 'number';

function browserStorage(kind: 'localStorage' | 'sessionStorage'): Store | null {
  try {
    return globalThis[kind] ?? null;
  } catch {
    return null;
  }
}
