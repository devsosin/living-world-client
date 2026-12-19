import { http, HttpResponse } from 'msw';
import type { CharacterSummary } from '@/domain/account';
import type { ErrorCode } from '@/domain/actions';

const STORE_KEY = 'lw.mock.accounts';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';

interface MockAccount {
  id: string;
  /** Normalized recovery code. */
  code: string;
  character: CharacterSummary | null;
}
interface MockSession {
  token: string;
  accountId: string;
  expiresAtMs: number;
}
interface Persisted {
  accounts: MockAccount[];
  sessions: MockSession[];
  counter: number;
}

/** What the server reads of a recovery code: no case, hyphens or spaces; `I`,`L` → `1`, `O` → `0`. */
export const normalizeCode = (raw: string): string =>
  raw.replace(/[\s-]/g, '').toUpperCase().replace(/[IL]/g, '1').replace(/O/g, '0');

/**
 * The mock account server (docs/accounts.md): guest accounts, 30-day sessions, recovery, one character
 * per account with a unique 1–16 char name. With a `store` (the browser mock) it survives a reload, so
 * a stored session keeps working in `pnpm dev:mock`.
 */
export class MockAccounts {
  private accounts: MockAccount[] = [];
  private sessions: MockSession[] = [];
  private counter = 0;
  /** Test/dev switches: the server's sign-up gate and world capacity. */
  signupOpen = true;
  worldFull = false;
  /** Fixed clock for tests. */
  now = () => Date.now();

  constructor(private readonly store: Pick<Storage, 'getItem' | 'setItem'> | null = null) {
    try {
      const raw = store?.getItem(STORE_KEY);
      if (raw) Object.assign(this, JSON.parse(raw) as Persisted);
    } catch {
      // start empty
    }
  }

  reset(): void {
    this.accounts = [];
    this.sessions = [];
    this.counter = 0;
    this.signupOpen = true;
    this.worldFull = false;
    this.save();
  }

  private save(): void {
    const data: Persisted = {
      accounts: this.accounts,
      sessions: this.sessions,
      counter: this.counter,
    };
    try {
      this.store?.setItem(STORE_KEY, JSON.stringify(data));
    } catch {
      // not persisted
    }
  }

  private nextCode(): string {
    let n = ++this.counter * 7919;
    let out = '';
    for (let i = 0; i < 30; i++) {
      out += ALPHABET[n % ALPHABET.length];
      n = Math.imul(n, 31) + 17 + i;
      n = Math.abs(n);
    }
    return out;
  }

  private openSession(accountId: string) {
    const session: MockSession = {
      token: `mock-session-${this.sessions.length + 1}-${this.now()}`,
      accountId,
      expiresAtMs: this.now() + THIRTY_DAYS_MS,
    };
    this.sessions.push(session);
    return session;
  }

  createGuest() {
    const account: MockAccount = {
      id: `acc-${this.accounts.length + 1}`,
      code: this.nextCode(),
      character: null,
    };
    this.accounts.push(account);
    const session = this.openSession(account.id);
    this.save();
    const c = account.code;
    const groups = c.match(/.{5}/g)!.join('-');
    return {
      account_id: account.id,
      session_token: session.token,
      expires_at_ms: session.expiresAtMs,
      recovery_code: groups,
    };
  }

  recover(code: string) {
    const account = this.accounts.find((a) => a.code === normalizeCode(code));
    if (!account) return null;
    const session = this.openSession(account.id);
    this.save();
    return {
      account_id: account.id,
      session_token: session.token,
      expires_at_ms: session.expiresAtMs,
    };
  }

  /** The account behind a Bearer header, or null (missing, unknown, expired, logged out). */
  accountFor(header: string | null): MockAccount | null {
    const token = header?.match(/^Bearer (.+)$/)?.[1];
    const session = this.sessions.find((s) => s.token === token);
    if (!session || session.expiresAtMs <= this.now()) return null;
    return this.accounts.find((a) => a.id === session.accountId) ?? null;
  }

  logout(header: string | null): void {
    const token = header?.match(/^Bearer (.+)$/)?.[1];
    this.sessions = this.sessions.filter((s) => s.token !== token);
    this.save();
  }

  /** Test helper: the server stops taking every session (expiry). */
  expireAll(): void {
    this.sessions = [];
    this.save();
  }

  me(account: MockAccount) {
    return {
      account_id: account.id,
      characters: account.character ? [account.character] : [],
      can_create_character: this.canCreate(account),
    };
  }

  private canCreate(account: MockAccount): boolean {
    return this.signupOpen && !this.worldFull && account.character === null;
  }

  createCharacter(
    account: MockAccount,
    rawName: unknown,
  ): { character: CharacterSummary } | { code: ErrorCode; message: string } {
    if (!this.signupOpen) return { code: 'SIGNUP_CLOSED', message: 'sign-up is closed' };
    if (this.worldFull) return { code: 'WORLD_FULL', message: 'the world is full' };
    const name = typeof rawName === 'string' ? rawName.trim() : '';
    const taken = this.accounts.some((a) => a.character?.name === name);
    // eslint-disable-next-line no-control-regex
    const bad = name === '' || [...name].length > 16 || /[\u0000-\u001f\u007f]/.test(name);
    if (account.character || bad || taken)
      return { code: 'INVALID_ACTION', message: 'name or account not allowed' };
    account.character = { character_id: `char-${account.id}`, name, level: 1 };
    this.save();
    return { character: account.character };
  }
}

/** Shared by the default handlers; tests reset it between cases. */
export const mockAccounts = new MockAccounts();

const rejected = (code: ErrorCode, message: string, status: number) =>
  HttpResponse.json({ status: 'rejected', code, message, state_version: 0 }, { status });
const unauthenticated = () => rejected('UNAUTHENTICATED', 'not signed in', 401);

export function createAccountHandlers(accounts: MockAccounts = mockAccounts) {
  const auth = (request: Request) => accounts.accountFor(request.headers.get('Authorization'));
  return [
    http.post('/api/auth/guest', () => HttpResponse.json(accounts.createGuest(), { status: 201 })),
    http.post('/api/auth/recover', async ({ request }) => {
      const body = (await request.json().catch(() => null)) as { recovery_code?: unknown } | null;
      const session =
        typeof body?.recovery_code === 'string' ? accounts.recover(body.recovery_code) : null;
      return session ? HttpResponse.json(session) : unauthenticated();
    }),
    http.post('/api/auth/logout', ({ request }) => {
      if (!auth(request)) return unauthenticated();
      accounts.logout(request.headers.get('Authorization'));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get('/api/me', ({ request }) => {
      const account = auth(request);
      return account ? HttpResponse.json(accounts.me(account)) : unauthenticated();
    }),
    http.post('/api/characters', async ({ request }) => {
      const account = auth(request);
      if (!account) return unauthenticated();
      const body = (await request.json().catch(() => null)) as { name?: unknown } | null;
      const result = accounts.createCharacter(account, body?.name);
      return 'character' in result
        ? HttpResponse.json(result, { status: 201 })
        : rejected(result.code, result.message, 422);
    }),
  ];
}
