import type { WorldEvent } from '@/domain/events';
import type { Nearby } from '@/domain/nearby';
import { decodeNearby } from '@/infrastructure/http/decode';
import type { WorldSnapshot } from '@/domain/snapshot';
import { decodeBattleEnd, decodeBattleMessage, isBattleStart } from './decodeBattle';
import type { BattleMessage } from '@/domain/battle';
import { SNAPSHOT_FRAME_KIND, snapshotFromFrame } from './protocol';

/** A parsed server frame, classified at the boundary. Anything else is `ignored`. */
export type ServerMessage =
  | { type: 'event'; event: WorldEvent }
  | { type: 'snapshot'; snapshot: WorldSnapshot }
  | { type: 'battle'; message: BattleMessage }
  /** `nearby_updated`: no seq, no state_version, not replayed (recovered from a snapshot). */
  | { type: 'nearby'; nearby: Nearby }
  | { type: 'ignored'; reason: string };

const EVENT_KINDS = new Set([
  'move_started',
  'move_completed',
  'move_cancelled',
  'encounter_started',
  'unit_enlisted',
  'state_changed',
  'battle_started',
  'battle_ended',
  'world_event_started',
  'world_event_updated',
  'world_event_resolved',
  'territory_changed',
  'war_report',
  'narration',
]);
const NEARBY_FRAME_KIND = 'nearby_updated';
const BATTLE_KINDS = new Set(['battle_frame', 'battle_snapshot']);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isSeq = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Parses one text frame. Never throws: malformed frames are reported as `ignored`. */
export function decodeServerMessage(raw: unknown): ServerMessage {
  if (typeof raw !== 'string') return { type: 'ignored', reason: 'not a text frame' };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { type: 'ignored', reason: 'invalid JSON' };
  }
  if (!isObject(body) || typeof body.kind !== 'string') {
    return { type: 'ignored', reason: 'missing kind' };
  }
  const { kind } = body;
  if (BATTLE_KINDS.has(kind)) {
    const message = decodeBattleMessage(body);
    return message ? { type: 'battle', message } : { type: 'ignored', reason: `malformed ${kind}` };
  }
  if (kind === NEARBY_FRAME_KIND) {
    const nearby = decodeNearby(body.payload);
    return nearby
      ? { type: 'nearby', nearby }
      : { type: 'ignored', reason: 'malformed nearby_updated' };
  }
  if (kind === SNAPSHOT_FRAME_KIND) {
    try {
      return { type: 'snapshot', snapshot: snapshotFromFrame(body) };
    } catch {
      return { type: 'ignored', reason: 'invalid snapshot' };
    }
  }
  if (EVENT_KINDS.has(kind)) {
    const event = decodeEvent(body);
    return event
      ? { type: 'event', event }
      : { type: 'ignored', reason: `malformed ${kind} event` };
  }
  return { type: 'ignored', reason: `unknown kind ${kind}` };
}

/** One confirmed event in the shared envelope (WebSocket frame or `GET /events` item); null if malformed. */
export function decodeEvent(body: unknown): WorldEvent | null {
  if (!isObject(body) || typeof body.kind !== 'string' || !EVENT_KINDS.has(body.kind)) return null;
  if (
    !isSeq(body.seq) ||
    // narration does not bump state_version, so it is not required there
    (body.kind !== 'narration' && !isSeq(body.state_version)) ||
    !isObject(body.payload) ||
    typeof body.text !== 'string' ||
    (body.kind === 'battle_started' && !isBattleStart(body.payload))
  ) {
    return null;
  }
  if (body.kind === 'battle_ended') {
    const payload = decodeBattleEnd(body.payload);
    return payload ? ({ ...body, payload } as unknown as WorldEvent) : null;
  }
  return body as unknown as WorldEvent;
}
