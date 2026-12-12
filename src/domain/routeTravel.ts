import type { GameMap, MapPoint, Route } from './map';

/** Walking speed on a road (design/04), km per hour; 1 map unit = 1 km. */
export const ROAD_SPEED_KMH = 4;

const dist = (a: MapPoint, b: MapPoint) => Math.hypot(b.x - a.x, b.y - a.y);

/**
 * Road length and time derived from the end nodes' coordinates (the server dropped
 * `distance_km`/`duration_minutes` from routes). Display only; the path preview is the real answer.
 */
export function routeTravel(map: GameMap, route: Route): { km: number; seconds: number } | null {
  const a = map.locations.find((l) => l.id === route.a)?.point;
  const b = map.locations.find((l) => l.id === route.b)?.point;
  if (!a || !b) return null;
  const km = dist(a, b);
  return { km, seconds: Math.round((km / ROAD_SPEED_KMH) * 3600) };
}
