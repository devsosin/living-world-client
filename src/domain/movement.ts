/** Move in progress. Position is derived from the clock; arrival is decided by the server. */
export interface Movement {
  route_id: string;
  from_id: string;
  to_id: string;
  /** Game seconds, same scale as `WorldClock.game_time_s`. */
  started_at_game_s: number;
  arrives_at_game_s: number;
}

/** Something met on arrival. Combat and taming are a separate contract (client#8). */
export interface Encounter {
  id: string;
  species_id: string;
  name: string;
  tameable: boolean;
}
