import type { ActionAccepted, ActionRejected } from '@/domain/actions';
import type { WorldSnapshot } from '@/domain/snapshot';

/** Boundary checks: validate the fields the client relies on once, here, then trust the types. */

export class DecodeError extends Error {
  constructor(what: string) {
    super(`Unexpected server response: ${what}`);
    this.name = 'DecodeError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function need(ok: boolean, what: string): asserts ok {
  if (!ok) throw new DecodeError(what);
}

export function decodeSnapshot(body: unknown): WorldSnapshot {
  need(isObject(body), 'snapshot is not an object');
  need(typeof body.seq === 'number', 'snapshot.seq');
  need(typeof body.state_version === 'number', 'snapshot.state_version');
  need(isObject(body.clock) && typeof body.clock.game_time_s === 'number', 'snapshot.clock');
  need(isObject(body.map) && Array.isArray(body.map.locations), 'snapshot.map');
  need(isObject(body.character) && isObject(body.character.position), 'snapshot.character');
  need(isObject(body.squad) && Array.isArray(body.squad.units), 'snapshot.squad');
  need(Array.isArray(body.available_actions), 'snapshot.available_actions');
  return body as unknown as WorldSnapshot;
}

export function decodeAccepted(body: unknown): ActionAccepted {
  need(isObject(body) && body.status === 'accepted', 'action response status');
  need(typeof body.state_version === 'number', 'action.state_version');
  return body as unknown as ActionAccepted;
}

/** Returns null when the body is not the `{status: 'rejected', ...}` error shape. */
export function decodeRejected(body: unknown): ActionRejected | null {
  if (!isObject(body) || body.status !== 'rejected') return null;
  if (typeof body.code !== 'string' || typeof body.message !== 'string') return null;
  if (typeof body.state_version !== 'number') return null;
  return body as unknown as ActionRejected;
}
