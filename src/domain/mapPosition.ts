import type { Position } from './character';
import type { GameMap, Location, MapPoint, Route } from './map';
import type { GameSeconds, LocationId } from './types';

/** Where the player is drawn: on a node, or part-way along a route. */
export type PlayerPlace =
  | { kind: 'node'; location: LocationId; point: MapPoint }
  | {
      kind: 'route';
      route: Route;
      from: LocationId;
      to: LocationId;
      /** 0..1 from `from` toward `to`. */
      fraction: number;
      /** True while the clock still advances the marker (false when stopped). */
      moving: boolean;
      point: MapPoint;
    };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const findLocation = (map: GameMap, id: LocationId): Location | undefined =>
  map.locations.find((l) => l.id === id);

export const routesAt = (map: GameMap, id: LocationId): Route[] =>
  map.routes.filter((r) => r.a === id || r.b === id);

export const otherEnd = (route: Route, id: LocationId): LocationId =>
  route.a === id ? route.b : route.a;

export function lerp(a: MapPoint, b: MapPoint, t: number): MapPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/**
 * Mirror of the server's `GameMap::point_at`: fraction = elapsed / route seconds, clamped.
 * Past 1 the marker waits at `to`; arrival is only real once the server confirms it.
 */
export function placePlayer(
  map: GameMap,
  position: Position,
  gameSeconds: GameSeconds,
): PlayerPlace | null {
  if (position.type === 'at_node') {
    const loc = findLocation(map, position.location);
    return loc ? { kind: 'node', location: loc.id, point: loc.point } : null;
  }
  const route = map.routes.find((r) => r.id === position.route);
  const from = findLocation(map, position.from);
  const to = findLocation(map, position.to);
  if (!route || !from || !to) return null;
  const total = route.duration_minutes * 60;
  const traveled =
    position.type === 'on_route' ? gameSeconds - position.departed_at : position.traveled_seconds;
  const fraction = total > 0 ? clamp01(traveled / total) : 1;
  return {
    kind: 'route',
    route,
    from: from.id,
    to: to.id,
    fraction,
    moving: position.type === 'on_route',
    point: lerp(from.point, to.point, fraction),
  };
}
