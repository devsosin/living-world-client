import {
  accountErrorText,
  characterNameProblem,
  entryStep,
  formatRecoveryCode,
  type Me,
} from './account';

const me = (over: Partial<Me> = {}): Me => ({
  account_id: 'a1',
  characters: [],
  can_create_character: true,
  ...over,
});
const base = { hasSession: true, rejected: false, pendingCode: false, me: me() };

describe('entryStep', () => {
  it('starts a guest account when there is no session', () => {
    expect(entryStep({ ...base, hasSession: false, me: null })).toBe('start');
  });
  it('asks for the recovery code when the stored session was refused', () => {
    expect(entryStep({ ...base, hasSession: false, rejected: true, me: null })).toBe('recover');
  });
  it('keeps the code screen until it is confirmed, before anything else', () => {
    expect(entryStep({ ...base, pendingCode: true })).toBe('save-code');
    expect(entryStep({ ...base, pendingCode: true, me: null })).toBe('save-code');
  });
  it('waits for /me, then names the character, then plays', () => {
    expect(entryStep({ ...base, me: null })).toBe('loading');
    expect(entryStep(base)).toBe('create-character');
    const ch = { character_id: 'c1', name: '하늘', level: 1 };
    expect(entryStep({ ...base, me: me({ characters: [ch], can_create_character: false }) })).toBe(
      'play',
    );
  });
  it('says closed when no character exists and none can be made', () => {
    expect(entryStep({ ...base, me: me({ can_create_character: false }) })).toBe('closed');
  });
});

describe('characterNameProblem', () => {
  it.each([
    ['하늘', null],
    ['  하늘  ', null],
    ['가'.repeat(16), null],
  ])('accepts %j', (name, expected) => expect(characterNameProblem(name)).toBe(expected));

  it.each(['', '   ', '가'.repeat(17), 'a\u0007b'])('rejects %j', (name) =>
    expect(characterNameProblem(name)).not.toBeNull(),
  );
});

describe('formatRecoveryCode', () => {
  it('groups by five and ignores case, hyphens and spaces', () => {
    expect(formatRecoveryCode('abcde fghjk-12345')).toBe('ABCDE-FGHJK-12345');
    expect(formatRecoveryCode('')).toBe('');
  });
});

describe('accountErrorText', () => {
  it('tells a wrong recovery code from a wrong name', () => {
    expect(accountErrorText('recover', 401, 'UNAUTHENTICATED')).toContain('복구 코드');
    expect(accountErrorText('character', 422, 'INVALID_ACTION')).toContain('이름');
  });
  it('names the closed and full cases and rate limits', () => {
    expect(accountErrorText('character', 422, 'SIGNUP_CLOSED')).toContain('받지 않아요');
    expect(accountErrorText('character', 422, 'WORLD_FULL')).toContain('가득');
    expect(accountErrorText('guest', 429, 'RATE_LIMITED')).toContain('잦아요');
    expect(accountErrorText('guest', null, null)).toContain('연결하지 못했어요');
  });
});
