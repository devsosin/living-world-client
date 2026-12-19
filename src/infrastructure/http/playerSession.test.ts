import { createPlayerSession } from './playerSession';

const memoryStore = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

describe('playerSession', () => {
  it('keeps the session across instances (a closed tab) and notifies listeners', () => {
    const local = memoryStore();
    const a = createPlayerSession(local, memoryStore());
    const seen = vi.fn();
    a.subscribe(seen);
    a.setSession({ token: 't1', expiresAtMs: 5 });
    expect(seen).toHaveBeenCalled();
    expect(createPlayerSession(local, memoryStore()).getToken()).toBe('t1');
  });

  it('flags a refused session but not a logout, and clears the pending code with it', () => {
    const s = createPlayerSession(memoryStore(), memoryStore());
    s.setSession({ token: 't1', expiresAtMs: 5 });
    s.setPendingRecoveryCode('CODE');
    s.clear('expired');
    expect(s.getToken()).toBeNull();
    expect(s.wasRejected()).toBe(true);
    expect(s.getPendingRecoveryCode()).toBeNull();
    s.setSession({ token: 't2', expiresAtMs: 5 });
    expect(s.wasRejected()).toBe(false);
    s.clear('logout');
    expect(s.wasRejected()).toBe(false);
  });

  it('keeps the pending code in the transient store only', () => {
    const local = memoryStore();
    const transient = memoryStore();
    const s = createPlayerSession(local, transient);
    s.setPendingRecoveryCode('ABC');
    expect(transient.m.size).toBe(1);
    expect(local.m.size).toBe(0);
    expect(createPlayerSession(local, transient).getPendingRecoveryCode()).toBe('ABC');
  });

  it('falls back to memory when storage is blocked', () => {
    const s = createPlayerSession(null, null);
    s.setSession({ token: 'm', expiresAtMs: 1 });
    s.setPendingRecoveryCode('X');
    expect(s.getToken()).toBe('m');
    expect(s.getPendingRecoveryCode()).toBe('X');
    s.clear();
    expect(s.getToken()).toBeNull();
  });
});
