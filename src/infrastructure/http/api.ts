import type { ApiPort, PlayerSessionPort } from '@/application/ports';
import { ApiError } from '@/application/errors';
import { newUuid } from './uuid';
import { decodeBlocked, decodeChatHistory, decodeChatSent, decodeReportId } from './decodeChat';
import { decodeCodexIndex, decodeCodexTable } from './decodeCodex';
import {
  decodeAccepted,
  decodeAiStatus,
  decodeAllocationPreview,
  decodePathPreview,
  decodeBattleAccepted,
  decodeEventsPage,
  decodeRejected,
  isObject,
  decodeSnapshot,
} from './decode';

/** Same-origin API prefix (dev proxy / reverse proxy forwards it to the Rust server). */
const API_PREFIX = '/api';

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

/** Sends a request; non-2xx responses become `ApiError` carrying the server's `code`/`message`. */
export async function apiFetch(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${API_PREFIX}${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const body = await readJson(res);
  if (res.ok) return body;
  const rejected = decodeRejected(body);
  if (rejected) throw ApiError.fromRejection(res.status, rejected);
  // The admin endpoints answer `{ "error": "<code>" }` (server docs/admin-proposals.md).
  // `WORLD_PAUSED` may come without the full rejection fields (`{ "code": "WORLD_PAUSED" }`).
  const adminCode = !isObject(body)
    ? null
    : typeof body.error === 'string'
      ? body.error
      : body.code === 'WORLD_PAUSED'
        ? body.code
        : null;
  throw new ApiError(res.status, res.statusText, adminCode);
}

/**
 * `apiFetch` with the player's session: the Bearer header goes on every call, and a 401 for the token
 * that was sent drops that session (it expired or was closed), so the entry flow asks for the recovery
 * code. No token = no header: the server's pre-account contract (`Legacy`) still answers.
 */
export function createSessionFetch(session?: PlayerSessionPort) {
  const authHeaders = (token: string | null): Record<string, string> =>
    token ? { Authorization: `Bearer ${token}` } : {};
  const call = async (path: string, init: RequestInit = {}): Promise<unknown> => {
    const token = session?.getToken() ?? null;
    try {
      return await apiFetch(path, {
        ...init,
        headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
      });
    } catch (e) {
      if (token && e instanceof ApiError && e.status === 401 && session?.getToken() === token)
        session.clear('expired');
      throw e;
    }
  };
  return { call, authHeaders: () => authHeaders(session?.getToken() ?? null) };
}

/** `ApiPort` over `fetch` for one world. The server owns all state; this only sends intents. */
export function createHttpApi(worldId: string, session?: PlayerSessionPort): ApiPort {
  const base = `/worlds/${encodeURIComponent(worldId)}`;
  const { call, authHeaders } = createSessionFetch(session);
  return {
    async getSnapshot() {
      return decodeSnapshot(await call(`${base}/snapshot`));
    },
    async getEvents({ limit, beforeSeq } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set('limit', String(limit));
      if (beforeSeq !== undefined) query.set('before_seq', String(beforeSeq));
      const qs = query.size > 0 ? `?${query}` : '';
      return decodeEventsPage(await call(`${base}/events${qs}`));
    },
    async submitAction(draft, expectedStateVersion, idempotencyKey = newUuid()) {
      const body = JSON.stringify({
        ...draft,
        expected_state_version: expectedStateVersion,
        idempotency_key: idempotencyKey,
      });
      return decodeAccepted(await call(`${base}/actions`, { method: 'POST', body }));
    },
    async previewPath(target, mode = 'walk', signal) {
      const query = new URLSearchParams({ x: String(target.x), y: String(target.y), mode });
      return decodePathPreview(await call(`${base}/path_preview?${query}`, { signal }));
    },
    async getAllocationPreview(signal) {
      return decodeAllocationPreview(await call(`${base}/allocation_preview`, { signal }));
    },
    async getCodexIndex() {
      return decodeCodexIndex(await call('/codex'));
    },
    async getAiStatus() {
      return decodeAiStatus(await call('/ai/status'));
    },
    async getCodexTable(table) {
      return decodeCodexTable(await call(`/codex/${encodeURIComponent(table)}`));
    },
    async getBattleRecords(characterId, { limit, before } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set('limit', String(limit));
      if (before !== undefined) query.set('before', String(before));
      const qs = query.size > 0 ? `?${query}` : '';
      // Replay decoding (zstd + replay model) is only needed once the records sheet or player opens.
      const { decodeBattleRecords } = await import('./decodeReplay');
      return decodeBattleRecords(
        await call(`/characters/${encodeURIComponent(String(characterId))}/battles${qs}`),
      );
    },
    async getBattleReplay(battleId) {
      const res = await fetch(
        `${API_PREFIX}/battles/${encodeURIComponent(String(battleId))}/replay`,
        {
          credentials: 'same-origin',
          headers: authHeaders(),
        },
      );
      if (!res.ok) {
        const rejected = decodeRejected(await readJson(res));
        throw rejected
          ? ApiError.fromRejection(res.status, rejected)
          : new ApiError(res.status, res.statusText);
      }
      const { decodeReplayResponse } = await import('./decodeReplay');
      return decodeReplayResponse(res.headers, new Uint8Array(await res.arrayBuffer()));
    },
    async submitBattleInput(battleId, input, idempotencyKey = newUuid()) {
      const body = JSON.stringify({
        ...input,
        battle_id: battleId,
        idempotency_key: idempotencyKey,
      });
      return decodeBattleAccepted(await call(`${base}/actions`, { method: 'POST', body }));
    },
    async sendChat(channel, text) {
      const body = JSON.stringify({ channel, text });
      return decodeChatSent(await apiFetch(`${base}/chat`, { method: 'POST', body }));
    },
    async getChat(channel, limit) {
      const query = new URLSearchParams({ channel });
      if (limit !== undefined) query.set('limit', String(limit));
      return decodeChatHistory(await apiFetch(`${base}/chat?${query}`));
    },
    async getBlocked() {
      return decodeBlocked(await apiFetch(`${base}/blocks`));
    },
    async blockCharacter(characterId) {
      const body = JSON.stringify({ character_id: characterId });
      return decodeBlocked(await apiFetch(`${base}/blocks`, { method: 'POST', body }));
    },
    async unblockCharacter(characterId) {
      const path = `${base}/blocks/${encodeURIComponent(String(characterId))}`;
      return decodeBlocked(await apiFetch(path, { method: 'DELETE' }));
    },
    async reportChat(channel, messageId, reason) {
      const body = JSON.stringify({ channel, message_id: messageId, reason });
      return decodeReportId(await apiFetch(`${base}/reports`, { method: 'POST', body }));
    },
  };
}
