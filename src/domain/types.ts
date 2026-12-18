/** Primitive domain types shared by all layers. No framework imports allowed here. */

/** Monotonic sequence number of a server-confirmed event. */
export type EventSeq = number;

/** World version; bumped by every confirmed state change. Sent back as `expected_state_version`. */
export type StateVersion = number;

/** Game time as whole game seconds on the server's single clock (`0` = imperial year 1, day 1, 00:00:00). */
export type GameSeconds = number;

/** Numeric id of a world entity (character, unit, encounter). Actions carry it as a string. */
export type EntityId = number;

/** String ids that static data refers to by key. */
export type LocationId = string;
export type RouteId = string;
export type RegionId = string;
export type SpeciesId = string;

export type ConnectionStatus =
  'idle' | 'connecting' | 'open' | 'reconnecting' | 'closed' | 'replaced';
