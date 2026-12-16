import type { GameMap, LocationKind, MapPoint } from './map';
import { outskirtsSceneId, sceneIdFor } from './sceneView';
import { findLocation, type PlayerPlace } from './mapPosition';
import type { Movement } from './movement';
import type { PathView } from './path';
import type { GameSeconds } from './types';

/** Compass bearing (north 0, clockwise, degrees) of the step from `a` to `b`; map y grows to the south. Null for no step. */
export function bearingBetween(a: MapPoint, b: MapPoint): number | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return null;
  const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  return (deg + 360) % 360;
}

/**
 * Travel heading at `fraction` (0..1, by distance like `pointAtFraction`): the direction of the leg the character is on.
 * Null for a path without a usable leg (the scene then keeps north up).
 */
export function headingAtFraction(path: PathView, fraction: number): number | null {
  const { points, segments } = path;
  const total = segments.reduce((sum, s) => sum + s.distance_km, 0);
  let left = Math.min(1, Math.max(0, fraction)) * total;
  let last: number | null = null;
  for (const [i, seg] of segments.entries()) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) break;
    const h = bearingBetween(a, b);
    if (h !== null) last = h;
    if (left <= seg.distance_km && h !== null) return h;
    left -= seg.distance_km;
  }
  return last;
}

/** "약 12분", "약 1시간 5분": game time left, rounded up to the minute. */
export function remainingText(seconds: GameSeconds): string {
  const minutes = Math.max(1, Math.ceil(seconds / 60));
  if (minutes < 60) return `약 ${minutes}분`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `약 ${h}시간` : `약 ${h}시간 ${m}분`;
}

export interface TravelLine {
  /** "A → B" when the move names its ends, else "목적지로 이동 중". */
  title: string;
  /** "남은 1.8 km · 약 12분". */
  detail: string;
  /** 0..1 share of the trip done (display only). */
  fraction: number;
}

/** The progress line under the scene. `fraction` and `now` come from the server-confirmed move and the clock. */
export function travelLine(
  map: GameMap,
  movement: Movement,
  fraction: number,
  now: GameSeconds,
): TravelLine {
  const to = movement.to ? findLocation(map, movement.to)?.name : undefined;
  const from = movement.from ? findLocation(map, movement.from)?.name : undefined;
  const left = Math.max(0, movement.path.total_distance_km * (1 - fraction));
  const km = left < 10 ? left.toFixed(1) : Math.round(left).toString();
  return {
    title: to ? (from ? `${from} → ${to}` : `${to}(으)로 이동 중`) : '목적지로 이동 중',
    detail: `남은 ${km} km · ${remainingText(Math.max(0, movement.arrives_at_seconds - now))}`,
    fraction,
  };
}

/** Travel heading of a placed character (degrees, north 0 clockwise): the leg of a path, or the road's direction; null when standing or without a usable leg. */
export function headingOfPlace(map: GameMap, place: PlayerPlace | null): number | null {
  if (place?.kind === 'path') return headingAtFraction(place.path, place.fraction);
  if (place?.kind === 'route') {
    const from = findLocation(map, place.from)?.point;
    const to = findLocation(map, place.to)?.point;
    return from && to ? bearingBetween(from, to) : null;
  }
  return null;
}

/** Scene id for a place: the kingdom outskirts painting while walking toward a kingdom settlement (D-119/D-120), else the terrain scene. */
export function sceneIdForPlace(
  map: GameMap,
  place: PlayerPlace,
  locationKind?: LocationKind,
): string | null {
  const walking = place.kind !== 'node' && place.kind !== 'point' && place.moving;
  const outskirts = walking ? outskirtsSceneId(map, place.point, headingOfPlace(map, place)) : null;
  return outskirts ?? sceneIdFor(map, place.point, locationKind);
}
