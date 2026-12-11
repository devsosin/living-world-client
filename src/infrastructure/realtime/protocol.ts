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

/** Snapshot frame = `{ "kind": "snapshot", "payload": <WorldSnapshot> }`. Throws on a bad payload. */
export function snapshotFromFrame(frame: Record<string, unknown>): WorldSnapshot {
  return decodeSnapshot(frame.payload);
}
