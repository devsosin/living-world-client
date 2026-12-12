import type { MapPoint } from './map';

/** Map coordinates run 0..100 (1 unit = 1 km). */
export const MAP_SIZE = 100;

const round1 = (v: number) => Math.round(v * 10) / 10;

/**
 * A clicked position as a target: clamped to the map and rounded to 0.1 km, so the same spot
 * gives the same preview request. The server still validates (the client never decides reachability).
 */
export function toTarget(x: number, y: number): MapPoint {
  const clamp = (v: number) => Math.min(MAP_SIZE, Math.max(0, v));
  return { x: round1(clamp(x)), y: round1(clamp(y)) };
}

/** True when the click really hit the map (not the letterbox or margin around it). */
export function isOnMap(x: number, y: number): boolean {
  return (
    Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0 && x <= MAP_SIZE && y <= MAP_SIZE
  );
}
