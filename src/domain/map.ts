import type { LocationId, RegionId, RouteId } from './types';

/** Static world map (server `domain::map`): locations are nodes, routes are edges. */

export interface MapPoint {
  x: number;
  y: number;
}

export type LocationKind = 'settlement' | 'wilderness' | 'stronghold' | 'trade_road';

export interface Region {
  id: RegionId;
  name: string;
  danger: number;
  contested: boolean;
}

export interface Location {
  id: LocationId;
  name: string;
  region: RegionId;
  kind: LocationKind;
  danger: number;
  encounter_table: string | null;
  /** Drawing coordinates. */
  point: MapPoint;
}

export interface Route {
  id: RouteId;
  a: LocationId;
  b: LocationId;
  distance_km: number;
  /** Travel time in game minutes; real time = this * 60 / `time_scale` seconds. */
  duration_minutes: number;
  danger: number;
  blocked: boolean;
}

export interface GameMap {
  regions: Region[];
  locations: Location[];
  routes: Route[];
}
