/** Accounts (server docs/accounts.md, D-182 A): guest-first, a recovery code, one character per account. */

export const CHARACTER_NAME_MAX = 16;

export interface CharacterSummary {
  character_id: string;
  name: string;
  level: number;
}

/** `GET /me`. `can_create_character` = sign-up open + room in the world + this account has none. */
export interface Me {
  account_id: string;
  characters: CharacterSummary[];
  can_create_character: boolean;
}

/** What the server hands out when a session starts. The token is a credential: keep it out of logs and state stores. */
export interface Session {
  token: string;
  expiresAtMs: number;
}

/** `POST /auth/guest`: the one time the recovery code is shown. */
export interface GuestAccount {
  accountId: string;
  session: Session;
  recoveryCode: string;
}

/** Where the entry flow stands (derived, never stored). */
export type EntryStep =
  /** No session: make a guest account. */
  | 'start'
  /** Session present, `/me` not answered yet (or failed: retry). */
  | 'loading'
  /** Session was dropped (expired, logged out): sign in again with the recovery code. */
  | 'recover'
  /** Account exists, its code is not yet confirmed as saved. */
  | 'save-code'
  | 'create-character'
  /** No character and none can be made now (sign-up closed or world full). */
  | 'closed'
  | 'play';

export function entryStep(input: {
  hasSession: boolean;
  /** The session was rejected earlier in this page (or a stored one is no longer valid). */
  rejected: boolean;
  /** A code was issued on this device and is still waiting to be confirmed. */
  pendingCode: boolean;
  me: Me | null;
}): EntryStep {
  if (!input.hasSession) return input.rejected ? 'recover' : 'start';
  if (input.pendingCode) return 'save-code';
  const { me } = input;
  if (me === null) return 'loading';
  if (me.characters.length > 0) return 'play';
  return me.can_create_character ? 'create-character' : 'closed';
}

/** Why a name cannot be used, or null. The server decides in the end (uniqueness included). */
export function characterNameProblem(raw: string): string | null {
  const name = raw.trim();
  if (name === '') return '이름을 입력해 주세요.';
  if ([...name].length > CHARACTER_NAME_MAX) return `이름은 ${CHARACTER_NAME_MAX}자까지예요.`;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f]/.test(name)) return '쓸 수 없는 문자가 들어 있어요.';
  return null;
}

/** Recovery code shown in groups of five (`XXXXX-XXXXX-…`); the server ignores case, hyphens and spaces. */
export function formatRecoveryCode(code: string): string {
  const compact = code.replace(/[\s-]/g, '').toUpperCase();
  return compact.match(/.{1,5}/g)?.join('-') ?? '';
}

/** Words for a failed account call (HTTP status / error code from the server). */
export function accountErrorText(
  action: 'guest' | 'recover' | 'character',
  status: number | null,
  code: string | null,
): string {
  if (code === 'RATE_LIMITED' || status === 429)
    return '시도가 너무 잦아요. 잠시 뒤에 다시 해 주세요.';
  if (action === 'recover' && (code === 'UNAUTHENTICATED' || status === 401))
    return '복구 코드가 맞지 않아요. 다시 확인해 주세요.';
  if (code === 'SIGNUP_CLOSED') return '지금은 새 캐릭터를 받지 않아요.';
  if (code === 'WORLD_FULL') return '세계가 가득 찼어요. 나중에 다시 와 주세요.';
  if (action === 'character' && code === 'INVALID_ACTION')
    return '이미 쓰고 있는 이름이거나 쓸 수 없는 이름이에요. 다른 이름을 골라 주세요.';
  return '서버에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.';
}
