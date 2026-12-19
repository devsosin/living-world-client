import { http, HttpResponse } from 'msw';
import { ApiError } from '@/application/errors';
import { mockAccounts } from '@/infrastructure/mocks/accounts';
import { server } from '@/infrastructure/mocks/server';
import { createHttpAccount } from './account';
import { createHttpApi } from './api';
import { createPlayerSession } from './playerSession';

function setup() {
  const store = new Map<string, string>();
  const fake = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const session = createPlayerSession(fake, fake);
  return { session, account: createHttpAccount(session), api: createHttpApi('dev', session) };
}

describe('http account', () => {
  it('guest → character → me, with the code parked until confirmed', async () => {
    const { session, account } = setup();
    const guest = await account.createGuest();
    expect(guest.recoveryCode).toMatch(/^([A-Z0-9]{5}-){5}[A-Z0-9]{5}$/);
    expect(session.getToken()).toBe(guest.session.token);
    expect(session.getPendingRecoveryCode()).toBe(guest.recoveryCode);

    expect((await account.getMe()).can_create_character).toBe(true);
    const c = await account.createCharacter('  하늘 ');
    expect(c.name).toBe('하늘');
    const me = await account.getMe();
    expect(me.characters).toHaveLength(1);
    expect(me.can_create_character).toBe(false);
  });

  it('rejects a second character and a taken name with INVALID_ACTION', async () => {
    const a = setup();
    await a.account.createGuest();
    await a.account.createCharacter('하늘');
    await expect(a.account.createCharacter('다른')).rejects.toMatchObject({
      code: 'INVALID_ACTION',
    });
    const b = setup();
    await b.account.createGuest();
    await expect(b.account.createCharacter('하늘')).rejects.toMatchObject({
      code: 'INVALID_ACTION',
    });
  });

  it('reports a closed sign-up and a full world', async () => {
    const { account } = setup();
    await account.createGuest();
    mockAccounts.signupOpen = false;
    await expect(account.createCharacter('가')).rejects.toMatchObject({ code: 'SIGNUP_CLOSED' });
    mockAccounts.signupOpen = true;
    mockAccounts.worldFull = true;
    await expect(account.createCharacter('가')).rejects.toMatchObject({ code: 'WORLD_FULL' });
  });

  it('recovers the same account from a sloppily typed code', async () => {
    const first = setup();
    const guest = await first.account.createGuest();
    await first.account.createCharacter('하늘');
    const second = setup();
    await second.account.recover(` ${guest.recoveryCode.toLowerCase().replaceAll('-', ' ')} `);
    expect((await second.account.getMe()).characters[0]?.name).toBe('하늘');
  });

  it('a wrong recovery code is a 401 and stores nothing', async () => {
    const { session, account } = setup();
    await expect(account.recover('AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA')).rejects.toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
    });
    expect(session.getToken()).toBeNull();
  });

  it('logout closes the session on the server and here, even when the call fails', async () => {
    const { session, account } = setup();
    await account.createGuest();
    server.use(http.post('/api/auth/logout', () => HttpResponse.error()));
    await account.logout();
    expect(session.getToken()).toBeNull();
    expect(session.wasRejected()).toBe(false);
  });
});

describe('http api with a session', () => {
  it('sends the Bearer token on world calls', async () => {
    const { account, api, session } = setup();
    await account.createGuest();
    let header: string | null = null;
    server.use(
      http.get('/api/worlds/dev/events', ({ request }) => {
        header = request.headers.get('Authorization');
        return HttpResponse.json({ events: [], state_version: 1, next_before_seq: null });
      }),
    );
    await api.getEvents();
    expect(header).toBe(`Bearer ${session.getToken()}`);
  });

  it('sends no header without a session (pre-account contract)', async () => {
    const { api } = setup();
    let header: string | null = 'unset';
    server.use(
      http.get('/api/worlds/dev/events', ({ request }) => {
        header = request.headers.get('Authorization');
        return HttpResponse.json({ events: [], state_version: 1, next_before_seq: null });
      }),
    );
    await api.getEvents();
    expect(header).toBeNull();
  });

  it('a 401 for the sent token drops the session and flags it refused', async () => {
    const { account, api, session } = setup();
    await account.createGuest();
    mockAccounts.expireAll();
    server.use(
      http.get('/api/worlds/dev/snapshot', () =>
        HttpResponse.json(
          { status: 'rejected', code: 'UNAUTHENTICATED', message: 'x', state_version: 0 },
          { status: 401 },
        ),
      ),
    );
    await expect(api.getSnapshot()).rejects.toBeInstanceOf(ApiError);
    expect(session.getToken()).toBeNull();
    expect(session.wasRejected()).toBe(true);
  });
});
