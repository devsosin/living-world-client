import type { LocationId, RegionId, RouteId } from './types';

/**
 * Static world map (server `domain::map`): locations are nodes, routes are roads between them.
 * Road length and time are not sent; derive them from coordinates (`routeTravel`).
 */

export interface MapPoint {
  x: number;
  y: number;
}

export type LocationKind = 'settlement' | 'wilderness' | 'stronghold' | 'trade_road' | 'dungeon';

export interface Region {
  id: RegionId;
  name: string;
  danger: number;
  contested: boolean;
  /** Kingdom region (server PR #341); absent on older servers (the client then falls back, see `kingdomRegionIds`). */
  kingdom?: boolean;
  /** Cell rectangles the region covers (inclusive ranges); absent on older servers. */
  area?: { x: [number, number]; y: [number, number] }[];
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
  danger: number;
  blocked: boolean;
}

export type TerrainKind = 'plain' | 'forest' | 'hills' | 'mountains' | 'swamp' | 'water';

/** Paints cells `x`/`y` (inclusive ranges) with `terrain`; later rects cover earlier ones. */
export interface TerrainRect {
  terrain: TerrainKind;
  x: [number, number];
  y: [number, number];
}

/** Terrain layer (server PR #42): a base kind plus painted rectangles over a `size` x `size` grid. */
export interface Terrain {
  size: number;
  base: TerrainKind;
  rects: TerrainRect[];
}

export interface GameMap {
  /** Absent on servers/mocks without the terrain layer; the map then draws a plain background. */
  terrain?: Terrain;
  regions: Region[];
  locations: Location[];
  routes: Route[];
}
