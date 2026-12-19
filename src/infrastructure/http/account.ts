import type { AccountPort, PlayerSessionPort } from '@/application/ports';
import type { CharacterSummary, Me } from '@/domain/account';
import { createSessionFetch, apiFetch } from './api';
import { isObject, need } from './decode';

const decodeCharacter = (v: unknown): CharacterSummary => {
  need(
    isObject(v) &&
      typeof v.character_id === 'string' &&
      typeof v.name === 'string' &&
      typeof v.level === 'number',
    'character summary',
  );
  return { character_id: v.character_id, name: v.name, level: v.level };
};

function decodeMe(body: unknown): Me {
  need(isObject(body), 'me');
  need(typeof body.account_id === 'string', 'me.account_id');
  need(Array.isArray(body.characters), 'me.characters');
  need(typeof body.can_create_character === 'boolean', 'me.can_create_character');
  return {
    account_id: body.account_id,
    characters: body.characters.map(decodeCharacter),
    can_create_character: body.can_create_character,
  };
}

function decodeSession(body: unknown) {
  need(isObject(body), 'session');
  need(typeof body.account_id === 'string', 'session.account_id');
  need(typeof body.session_token === 'string', 'session.session_token');
  need(typeof body.expires_at_ms === 'number', 'session.expires_at_ms');
  return {
    accountId: body.account_id,
    session: { token: body.session_token, expiresAtMs: body.expires_at_ms },
  };
}

/** `AccountPort` over `fetch`. Session calls never carry a token; the others go through the shared session fetch. */
export function createHttpAccount(session: PlayerSessionPort): AccountPort {
  const { call } = createSessionFetch(session);
  const post = (path: string, body?: unknown) =>
    apiFetch(path, {
      method: 'POST',
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  return {
    async createGuest() {
      const body = await post('/auth/guest');
      const { accountId, session: s } = decodeSession(body);
      need(isObject(body) && typeof body.recovery_code === 'string', 'guest.recovery_code');
      // The code is parked before the session becomes visible, so a reload in between cannot lose it.
      session.setPendingRecoveryCode(body.recovery_code);
      session.setSession(s);
      return { accountId, session: s, recoveryCode: body.recovery_code };
    },
    async recover(recoveryCode) {
      session.setSession(
        decodeSession(await post('/auth/recover', { recovery_code: recoveryCode })).session,
      );
    },
    async logout() {
      try {
        await call('/auth/logout', { method: 'POST' });
      } catch {
        // 401 = the server already closed it; offline = it will expire by itself. This device is done either way.
      }
      session.clear('logout');
    },
    async getMe() {
      return decodeMe(await call('/me'));
    },
    async createCharacter(name) {
      const body = await call('/characters', { method: 'POST', body: JSON.stringify({ name }) });
      need(isObject(body), 'created character');
      return decodeCharacter(body.character);
    },
  };
}
