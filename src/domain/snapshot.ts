import type { ActionId } from './actions';
import type { Army, Tactic } from './army';
import type { Character } from './character';
import type { WorldClock } from './clock';
import type { GameMap } from './map';
import type { Encounter, Movement } from './movement';
import type { EventSeq, StateVersion } from './types';

/** Full confirmed world state for this player (`GET /worlds/{id}/snapshot`). */
export interface WorldSnapshot {
  /** Last event sequence included in this snapshot. */
  seq: EventSeq;
  state_version: StateVersion;
  clock: WorldClock;
  map: GameMap;
  character: Character;
  army: Army;
  tactic: Tactic;
  /** Null when not moving. */
  movement: Movement | null;
  /** Null when not in an encounter. */
  encounter: Encounter | null;
  available_actions: ActionId[];
}
