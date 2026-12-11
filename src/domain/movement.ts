import type { EntityId, GameSeconds, LocationId, RouteId, SpeciesId } from './types';

/** Move in progress along one route. Position comes from the clock; arrival is the server's call. */
export interface Movement {
  route: RouteId;
  from: LocationId;
  to: LocationId;
  started_at_seconds: GameSeconds;
  arrives_at_seconds: GameSeconds;
}

/** Someone met on arrival. Combat and taming are a separate contract (client#8). */
export interface Encounter {
  id: EntityId;
  species: SpeciesId;
  name: string;
  tameable: boolean;
}
