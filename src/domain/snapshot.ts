import type { ActionId } from './actions';
import type { Character } from './character';
import type { WorldClock } from './clock';
import type { WorldMap } from './map';
import type { Encounter, Movement } from './movement';
import type { Squad } from './squad';
import type { EventSeq, StateVersion } from './types';

/** Full confirmed world state for this player (`GET /worlds/{id}/snapshot`). */
export interface WorldSnapshot {
  /** Last event sequence included in this snapshot. */
  seq: EventSeq;
  state_version: StateVersion;
  clock: WorldClock;
  map: WorldMap;
  character: Character;
  squad: Squad;
  movement: Movement | null;
  encounter: Encounter | null;
  available_actions: ActionId[];
}
