import type { MapPoint } from './map';
import type { MoveMode, MoveSwitch, PathView } from './path';
import type { EntityId, GameSeconds, LocationId, RouteId, SpeciesId } from './types';

/**
 * Move in progress: always a server `path` polyline. A location move also names `route`/`from`/`to`;
 * a move to a point has none of them. Position comes from the clock; arrival is the server's call.
 */
export interface Movement {
  route?: RouteId;
  from?: LocationId;
  to?: LocationId;
  /** Always present (a location move is a one-leg path). */
  path: PathView;
  started_at_seconds: GameSeconds;
  arrives_at_seconds: GameSeconds;
  /** 0..1 and position when the snapshot was read; later positions come from the clock. */
  progress?: number;
  point?: MapPoint;
  /** Current travel mode (`walk` when absent: older servers). */
  mode?: MoveMode;
  /** Planned change of mode (stamina runs out at `at_seconds`); absent when none is planned. */
  mode_switch?: MoveSwitch;
  /** `move_started` only: the server continued a move after a won battle. */
  resumed?: boolean;
  /** `move_started` only: a new target sent while moving (no cancel event before it). */
  redirected?: boolean;
}

/** Someone met on arrival. Combat and taming are a separate contract (client#8). */
export interface Encounter {
  id: EntityId;
  species: SpeciesId;
  name: string;
  tameable: boolean;
}
