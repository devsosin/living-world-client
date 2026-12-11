import type { BattleMessage } from '@/domain/battle';
import type { WorldEvent } from '@/domain/events';
import type { WorldSnapshot } from '@/domain/snapshot';
import { SNAPSHOT_FRAME_KIND, snapshotFromFrame } from './protocol';

/** A parsed server frame, classified at the boundary. Anything else is `ignored`. */
export type ServerMessage =
  | { type: 'event'; event: WorldEvent }
  | { type: 'snapshot'; snapshot: WorldSnapshot }
  | { type: 'battle'; message: BattleMessage }
  | { type: 'ignored'; reason: string };

const EVENT_KINDS = new Set([
  'move_started',
  'move_completed',
  'move_cancelled',
  'encounter_started',
  'unit_enlisted',
  'state_changed',
]);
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
    return { type: 'battle', message: body as BattleMessage };
  }
  if (kind === SNAPSHOT_FRAME_KIND) {
    try {
      return { type: 'snapshot', snapshot: snapshotFromFrame(body) };
    } catch {
      return { type: 'ignored', reason: 'invalid snapshot' };
    }
  }
  if (EVENT_KINDS.has(kind)) {
    if (
      isSeq(body.seq) &&
      isSeq(body.state_version) &&
      isObject(body.payload) &&
      typeof body.text === 'string'
    ) {
      return { type: 'event', event: body as unknown as WorldEvent };
    }
    return { type: 'ignored', reason: `malformed ${kind} event` };
  }
  return { type: 'ignored', reason: `unknown kind ${kind}` };
}
