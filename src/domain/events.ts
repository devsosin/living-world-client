import type { Position } from './character';
import type { Encounter } from './movement';
import type { SquadUnit } from './squad';
import type { EventSeq, StateVersion } from './types';

interface EventBase<K extends string, P> {
  seq: EventSeq;
  kind: K;
  payload: P;
  state_version: StateVersion;
}

/** Server-confirmed events (WebSocket `{seq, kind, payload, state_version}`). Combat frames: client#8. */
export type WorldEvent =
  | EventBase<'move_started', { route_id: string; arrives_at_game_s: number }>
  | EventBase<'move_cancelled', { position: Position }>
  | EventBase<'move_arrived', { location_id: string }>
  | EventBase<'encounter_started', Encounter>
  | EventBase<'squad_joined', SquadUnit>;
