import type { WorldSnapshot } from '@/domain/snapshot';
import type { EventSeq } from '@/domain/types';
import { decodeSnapshot } from '@/infrastructure/http/decode';

/**
 * CLIENT-SIDE ASSUMPTIONS about the WebSocket handshake. docs/15 only says "send the last seq on
 * reconnect; the server replays or answers with a `snapshot` message". Exact shapes are to be
 * confirmed by server#12; every such shape lives in this file so a change touches nothing else.
 */

/** Sent right after (re)open when a seq is known. */
export function resumeMessage(lastSeq: EventSeq): string {
  return JSON.stringify({ type: 'resume', resume_from: lastSeq });
}

/** `kind` of the server frame that replaces replay when the gap is too large. */
export const SNAPSHOT_FRAME_KIND = 'snapshot';

/** Frame sent to the old connection when a newer one for the same character replaces it. */
export const SESSION_REPLACED_FRAME_KIND = 'session_replaced';

/** Close code that follows `session_replaced`; auto-reconnect must stop on it (server#539). */
export const SESSION_REPLACED_CLOSE_CODE = 4001;

/** Snapshot frame = `{ "kind": "snapshot", "payload": <WorldSnapshot> }`. Throws on a bad payload. */
export function snapshotFromFrame(frame: Record<string, unknown>): WorldSnapshot {
  return decodeSnapshot(frame.payload);
}

/** Browsers cannot set headers on a WebSocket: the session token rides in the subprotocol (never in the URL, which ends up in access logs). Server docs/accounts.md. */
export function sessionSubprotocol(token: string): string {
  return `bearer.${token}`;
}
