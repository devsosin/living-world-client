import type { GameMap, LocationKind, MapPoint } from '@/domain/map';
import type { PlayerPlace } from '@/domain/mapPosition';
import type { LocationId } from '@/domain/types';

/**
 * Renderer-neutral data for the map: what to draw, with no SVG or React in it. `MapSvg` is one
 * renderer; a PixiJS one can take the same `MapView` later.
 */
export type NodeShape = 'stronghold' | 'explore' | 'contested';

export interface NodeMarker {
  id: LocationId;
  name: string;
  point: MapPoint;
  shape: NodeShape;
  danger: number;
  current: boolean;
  selected: boolean;
}

export interface RouteLine {
  id: string;
  from: MapPoint;
  to: MapPoint;
  danger: number;
  blocked: boolean;
  /** On the player's current route, or touching the selected node. */
  highlighted: boolean;
}

export interface PlayerMarker {
  point: MapPoint;
  /** Short text for assistive tech, e.g. "아르덴 성문" or "이동 중 42%". */
  label: string;
  moving: boolean;
}

export interface MapView {
  nodes: NodeMarker[];
  routes: RouteLine[];
  player: PlayerMarker | null;
}

const STRONGHOLD_KINDS: LocationKind[] = ['settlement', 'stronghold'];

export function nodeShape(kind: LocationKind, contested: boolean): NodeShape {
  if (contested) return 'contested';
  return STRONGHOLD_KINDS.includes(kind) ? 'stronghold' : 'explore';
}

export const SHAPE_LABEL: Record<NodeShape, string> = {
  stronghold: '왕국 거점',
  explore: '탐험 지역',
  contested: '분쟁 지역',
};

export function buildMapView(
  map: GameMap,
  place: PlayerPlace | null,
  selected: LocationId | null,
  locationName: (id: LocationId) => string,
): MapView {
  const contested = new Set(map.regions.filter((r) => r.contested).map((r) => r.id));
  const pointOf = new Map(map.locations.map((l) => [l.id, l.point]));
  const here = place?.kind === 'node' ? place.location : null;
  const nodes = map.locations.map<NodeMarker>((l) => ({
    id: l.id,
    name: l.name,
    point: l.point,
    shape: nodeShape(l.kind, contested.has(l.region)),
    danger: l.danger,
    current: l.id === here,
    selected: l.id === selected,
  }));
  const routes = map.routes.flatMap<RouteLine>((r) => {
    const from = pointOf.get(r.a);
    const to = pointOf.get(r.b);
    if (!from || !to) return [];
    const onIt = place?.kind === 'route' && place.route.id === r.id;
    const touches = selected !== null && (r.a === selected || r.b === selected);
    return [
      { id: r.id, from, to, danger: r.danger, blocked: r.blocked, highlighted: onIt || touches },
    ];
  });
  let player: PlayerMarker | null = null;
  if (place?.kind === 'node') {
    player = { point: place.point, label: locationName(place.location), moving: false };
  } else if (place) {
    const pct = Math.round(place.fraction * 100);
    const what = place.moving ? '이동 중' : '경로 위에서 멈춤';
    player = {
      point: place.point,
      label: `${what} ${locationName(place.from)} → ${locationName(place.to)} ${pct}%`,
      moving: place.moving,
    };
  }
  return { nodes, routes, player };
}
