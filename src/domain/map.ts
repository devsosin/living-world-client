/** Static world map: locations (nodes) joined by routes (edges). Wire shape = server JSON. */

export interface Location {
  id: string;
  name: string;
  /** Map coordinates for drawing; not used for authoritative distance. */
  x: number;
  y: number;
}

export interface Route {
  id: string;
  from_id: string;
  to_id: string;
  /** Travel time in game seconds. Real time = this / clock.time_scale. */
  cost_game_s: number;
}

export interface WorldMap {
  locations: Location[];
  routes: Route[];
}
