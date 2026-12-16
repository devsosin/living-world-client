import type { Bearing, NearbyEntry, NearbyTier } from './nearby';
import type { GameMap, LocationKind, MapPoint, TerrainKind } from './map';

/**
 * Pieces shared by the two third-person scenes (design/29 7절): bearing + ring -> screen position
 * (`placeMarker`), and which painted background fits the place. Display only: nothing here decides
 * anything about the world.
 */

const BEARING_DEGREES: Record<string, number> = {
  n: 0,
  ne: 45,
  e: 90,
  se: 135,
  s: 180,
  sw: 225,
  w: 270,
  nw: 315,
};

/** North first, clockwise (design/29 6.2). */
export const BEARING_ORDER = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'] as const;

/** Ring radius (share of the half axis) per perception tier; an unknown tier counts as far. */
export const RING_RADIUS = { near: 0.35, far: 0.65, sign: 0.95 } as const;

/** Frame of reference: the map's north is up, or the travel heading (degrees, north 0 clockwise) is up. */
export type SceneFrame = { kind: 'north' } | { kind: 'heading'; degrees: number };

/** Ellipse the rings live on, in 0..1 view coordinates. */
export interface RingBox {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Placed {
  x: number;
  y: number;
}

export const bearingDegrees = (b: Bearing): number | null =>
  Object.hasOwn(BEARING_DEGREES, b) ? BEARING_DEGREES[b]! : null;

export const ringRadius = (tier: NearbyTier): number =>
  tier === 'near' ? RING_RADIUS.near : tier === 'sign' ? RING_RADIUS.sign : RING_RADIUS.far;

/** View position of a bearing on a ring; null for a bearing the client does not know. `radius` overrides the tier ring. */
export function placeMarker(
  bearing: Bearing,
  tier: NearbyTier,
  frame: SceneFrame,
  box: RingBox,
  radius: number = ringRadius(tier),
): Placed | null {
  const deg = bearingDegrees(bearing);
  if (deg === null) return null;
  const turned = frame.kind === 'heading' ? deg - frame.degrees : deg;
  const rad = (turned * Math.PI) / 180;
  return {
    x: box.cx + radius * box.rx * Math.sin(rad),
    y: box.cy - radius * box.ry * Math.cos(rad),
  };
}

export interface SceneMarker {
  entry: NearbyEntry;
  x: number;
  y: number;
}

export interface SceneOverflow {
  bearing: Bearing;
  /** Entries of this bearing that did not get a marker. */
  count: number;
  x: number;
  y: number;
}

/** At most this many markers per bearing; the rest is a "+N" (design/29 6.3). */
export const MAX_PER_BEARING = 3;
/** Sideways shift between markers of one bearing so they do not sit on each other. */
const SPREAD = 0.3;

const PRIORITY = (e: NearbyEntry) =>
  e.engageable
    ? 0
    : e.attitude === 'hostile'
      ? 1
      : e.tier === 'sign'
        ? 2
        : e.kind === 'landmark'
          ? 3
          : 4;

/**
 * Markers for `entries`: closest first inside a bearing, `maxPerBearing` per bearing, then "+N".
 * `maxTotal` keeps the most important ones (a close fight first, traces and places next, then NPCs).
 * Entries at distance 0 ("여기") and with unknown bearings get no marker.
 */
export function layoutMarkers(
  entries: readonly NearbyEntry[],
  frame: SceneFrame,
  box: RingBox,
  opts: { maxPerBearing?: number; maxTotal?: number } = {},
): { markers: SceneMarker[]; overflow: SceneOverflow[] } {
  const maxPer = opts.maxPerBearing ?? MAX_PER_BEARING;
  const byBearing = new Map<string, NearbyEntry[]>();
  for (const e of entries) {
    if (bearingDegrees(e.bearing) === null || e.distance_km === 0) continue;
    byBearing.set(e.bearing, [...(byBearing.get(e.bearing) ?? []), e]);
  }
  let markers: SceneMarker[] = [];
  const overflow: SceneOverflow[] = [];
  for (const [bearing, list] of byBearing) {
    list.sort((a, b) => a.distance_km - b.distance_km);
    const shown = list.slice(0, maxPer);
    shown.forEach((entry, i) => {
      const p = placeMarker(bearing, entry.tier, frame, box)!;
      // Shift tangentially (perpendicular to the bearing) around the ring position.
      const shift = (i - (shown.length - 1) / 2) * SPREAD;
      const turned =
        (bearingDegrees(bearing)! - (frame.kind === 'heading' ? frame.degrees : 0)) *
        (Math.PI / 180);
      markers.push({
        entry,
        x: p.x + shift * box.rx * Math.cos(turned),
        y: p.y + shift * box.ry * Math.sin(turned),
      });
    });
    if (list.length > shown.length) {
      const p = placeMarker(bearing, 'sign', frame, box, 1.02)!;
      overflow.push({ bearing, count: list.length - shown.length, ...p });
    }
  }
  if (opts.maxTotal !== undefined && markers.length > opts.maxTotal) {
    markers = [...markers]
      .sort(
        (a, b) =>
          PRIORITY(a.entry) - PRIORITY(b.entry) || a.entry.distance_km - b.entry.distance_km,
      )
      .slice(0, opts.maxTotal);
  }
  return { markers, overflow };
}

/** Terrain of the map cell under `point` (later rects cover earlier ones); null without a terrain layer. */
export function terrainAt(map: GameMap, point: MapPoint): TerrainKind | null {
  const t = map.terrain;
  if (!t) return null;
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  let kind: TerrainKind = t.base;
  for (const r of t.rects) {
    if (x >= r.x[0] && x <= r.x[1] && y >= r.y[0] && y <= r.y[1]) kind = r.terrain;
  }
  return kind;
}

const WATER_REACH = 2;
const TERRAIN_SCENE: Record<Exclude<TerrainKind, 'water'>, string> = {
  plain: 'scene_terrain_plain_01',
  forest: 'scene_terrain_forest_01',
  hills: 'scene_terrain_hills_01',
  mountains: 'scene_terrain_mountains_01',
  swamp: 'scene_terrain_swamp_01',
};

/**
 * Scene background id for a place (design/25 "지형 → 배경 매핑"): a trade road or a dungeon location wins over the
 * terrain, land next to water is the shore, a place without terrain data falls back to the plain.
 */
export function sceneIdFor(
  map: GameMap,
  point: MapPoint,
  locationKind?: LocationKind,
): string | null {
  if (locationKind === 'trade_road') return 'scene_terrain_trade_road_01';
  if (locationKind === 'dungeon') return 'scene_terrain_dungeon_01';
  const here = terrainAt(map, point);
  if (here === null) return null;
  if (here === 'water') return 'scene_terrain_waterside_01';
  for (let dy = -WATER_REACH; dy <= WATER_REACH; dy++) {
    for (let dx = -WATER_REACH; dx <= WATER_REACH; dx++) {
      if (terrainAt(map, { x: point.x + dx, y: point.y + dy }) === 'water')
        return 'scene_terrain_waterside_01';
    }
  }
  return TERRAIN_SCENE[here] ?? null;
}
