import type { ApiPort } from '@/application/ports';
import { ApiError } from '@/application/errors';
import { newUuid } from './uuid';
import { decodeBattleRecords, decodeReplayResponse } from './decodeReplay';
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
  const adminCode = isObject(body) && typeof body.error === 'string' ? body.error : null;
  throw new ApiError(res.status, res.statusText, adminCode);
}

/** `ApiPort` over `fetch` for one world. The server owns all state; this only sends intents. */
export function createHttpApi(worldId: string): ApiPort {
  const base = `/worlds/${encodeURIComponent(worldId)}`;
  return {
    async getSnapshot() {
      return decodeSnapshot(await apiFetch(`${base}/snapshot`));
    },
    async getEvents({ limit, beforeSeq } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set('limit', String(limit));
      if (beforeSeq !== undefined) query.set('before_seq', String(beforeSeq));
      const qs = query.size > 0 ? `?${query}` : '';
      return decodeEventsPage(await apiFetch(`${base}/events${qs}`));
    },
    async submitAction(draft, expectedStateVersion, idempotencyKey = newUuid()) {
      const body = JSON.stringify({
        ...draft,
        expected_state_version: expectedStateVersion,
        idempotency_key: idempotencyKey,
      });
      return decodeAccepted(await apiFetch(`${base}/actions`, { method: 'POST', body }));
    },
    async previewPath(target, mode = 'walk', signal) {
      const query = new URLSearchParams({ x: String(target.x), y: String(target.y), mode });
      return decodePathPreview(await apiFetch(`${base}/path_preview?${query}`, { signal }));
    },
    async getAllocationPreview(signal) {
      return decodeAllocationPreview(await apiFetch(`${base}/allocation_preview`, { signal }));
    },
    async getCodexIndex() {
      return decodeCodexIndex(await apiFetch('/codex'));
    },
    async getAiStatus() {
      return decodeAiStatus(await apiFetch('/ai/status'));
    },
    async getCodexTable(table) {
      return decodeCodexTable(await apiFetch(`/codex/${encodeURIComponent(table)}`));
    },
    async getBattleRecords(characterId, { limit, before } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set('limit', String(limit));
      if (before !== undefined) query.set('before', String(before));
      const qs = query.size > 0 ? `?${query}` : '';
      return decodeBattleRecords(
        await apiFetch(`/characters/${encodeURIComponent(String(characterId))}/battles${qs}`),
      );
    },
    async getBattleReplay(battleId) {
      const res = await fetch(
        `${API_PREFIX}/battles/${encodeURIComponent(String(battleId))}/replay`,
        {
          credentials: 'same-origin',
        },
      );
      if (!res.ok) {
        const rejected = decodeRejected(await readJson(res));
        throw rejected
          ? ApiError.fromRejection(res.status, rejected)
          : new ApiError(res.status, res.statusText);
      }
      return decodeReplayResponse(res.headers, new Uint8Array(await res.arrayBuffer()));
    },
    async submitBattleInput(battleId, input, idempotencyKey = newUuid()) {
      const body = JSON.stringify({
        ...input,
        battle_id: battleId,
        idempotency_key: idempotencyKey,
      });
      return decodeBattleAccepted(await apiFetch(`${base}/actions`, { method: 'POST', body }));
    },
  };
}
