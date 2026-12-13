import type { MapPoint } from './map';
import type { GameSeconds } from './types';

/** Travel mode: `walk` (default) or `run` (costs stamina; PHASE 1). The server rejects unknown values. */
export type MoveMode = 'walk' | 'run';

/** One leg between two consecutive path points. */
export interface PathSegment {
  distance_km: number;
  /** Game seconds this leg takes. */
  seconds: GameSeconds;
}

/**
 * Server-computed polyline (`PathView`, server PR #43). `segments[i]` joins `points[i]` and
 * `points[i + 1]`. The client never builds or edits one; it only draws what the server sent.
 */
export interface PathView {
  mode: MoveMode;
  points: MapPoint[];
  segments: PathSegment[];
  total_seconds: GameSeconds;
  total_distance_km: number;
}

/** Body of `GET /worlds/{id}/path_preview` when the server found a way (read-only, state unchanged). */
export interface PathPreview {
  path: PathView;
  state_version: number;
}

const lerp = (a: MapPoint, b: MapPoint, t: number): MapPoint => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/**
 * Where the marker is `elapsed` game seconds after the move started: walks the legs by their
 * seconds and interpolates inside the current one (mirror of the server's `sample_at`).
 * Clamped: before the start it is the first point, after the end the last point (arrival itself
 * is only real once the server confirms it).
 */
export function sampleAt(path: PathView, elapsed: GameSeconds): MapPoint {
  const { points, segments } = path;
  const first = points[0];
  if (!first) return { x: 0, y: 0 };
  let left = Math.max(0, elapsed);
  for (const [i, seg] of segments.entries()) {
    const a = points[i];
    const b = points[i + 1];
    if (!a || !b) break;
    if (left <= seg.seconds) return seg.seconds > 0 ? lerp(a, b, left / seg.seconds) : b;
    left -= seg.seconds;
  }
  return points[points.length - 1] ?? first;
}

/** 0..1 share of the whole trip done after `elapsed` game seconds. */
export function pathFraction(path: PathView, elapsed: GameSeconds): number {
  return path.total_seconds > 0 ? Math.min(1, Math.max(0, elapsed / path.total_seconds)) : 1;
}
