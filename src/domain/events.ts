import type { Tactic, Unit } from './army';
import type { Encounter, Movement } from './movement';
import type { EntityId, EventSeq, LocationId, StateVersion } from './types';

/** Why a `state_changed` event happened; tagged on `type`. */
export type StateChangeCause =
  | { type: 'rested'; hp: number; mp: number }
  | { type: 'unit_released'; unit_id: EntityId }
  | { type: 'tactic_set'; tactic: Tactic };

/** `kind` + `payload` adjacent tag, as the server serializes it. */
export type EventBody =
  | { kind: 'move_started'; payload: Movement }
  | { kind: 'move_completed'; payload: { location: LocationId } }
  | { kind: 'move_cancelled'; payload: { returned_to: LocationId } }
  | { kind: 'encounter_started'; payload: { encounter: Encounter } }
  | { kind: 'unit_enlisted'; payload: { unit: Unit } }
  | { kind: 'state_changed'; payload: { cause: StateChangeCause } };

export type EventKind = EventBody['kind'];

/** Server-confirmed event (WebSocket). Combat frames: client#8. */
export type WorldEvent = {
  seq: EventSeq;
  state_version: StateVersion;
  /** Server-template narration (not AI). */
  text: string;
} & EventBody;
