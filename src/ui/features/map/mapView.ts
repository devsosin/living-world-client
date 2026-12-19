import type { GameMap, LocationKind, MapPoint, Terrain } from '@/domain/map';
import type { PlayerPlace } from '@/domain/mapPosition';
import type { PathView } from '@/domain/path';
import type { PartyPin } from '@/domain/partyView';
import type { LocationId } from '@/domain/types';
import {
  incidentPins,
  legendFactions,
  territoryShades,
  type IncidentPin,
  type LegendFaction,
  type TerritoryShade,
} from '@/domain/territoryView';
import { frontMarkers, warEventIds, type FrontMarker } from '@/domain/warFront';
import type { Incident, WorldView } from '@/domain/world';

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
  /** Place kind; picks the node icon (`map` atlas) when there is one. */
  kind: LocationKind;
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

/** Where the player asked to go. `blocked`: the server said there is no way. */
export interface TargetMarker {
  point: MapPoint;
  status: 'pending' | 'ready' | 'blocked';
}

/** A polyline the server computed: the preview before confirming, or the active move's path. */
export interface Trail {
  kind: 'preview' | 'active';
  points: MapPoint[];
}

/** What the move flow adds on top of the static map. */
export interface MapOverlay {
  target: TargetMarker | null;
  preview: PathView | null;
}

export const NO_OVERLAY: MapOverlay = { target: null, preview: null };

/** Server world state to draw over the map, with the player's layer choices. */
export interface MapLayerInput {
  world: WorldView | undefined;
  territory: boolean;
  incidents: boolean;
  /** Border-war fronts (`world.wars[]`): the front line and skirmish markers. */
  warFront: boolean;
  /** Other party members (not a layer switch: a party is always shown). */
  party?: PartyPin[];
}

export const NO_LAYERS: MapLayerInput = {
  world: undefined,
  territory: false,
  incidents: false,
  warFront: false,
};

export interface MapView {
  terrain: Terrain | null;
  trail: Trail | null;
  target: TargetMarker | null;
  nodes: NodeMarker[];
  routes: RouteLine[];
  player: PlayerMarker | null;
  /** Region tint by controller (empty when the layer is off or the server sent no territories). */
  territories: TerritoryShade[];
  /** Controllers present in `territories`, for the legend. */
  factions: LegendFaction[];
  /** Whether any shaded region is contested (legend hatch entry). */
  hasContested: boolean;
  pins: IncidentPin[];
  /** Border wars with a place on the map; empty when the layer is off. */
  fronts: FrontMarker[];
  party: PartyPin[];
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
  overlay: MapOverlay = NO_OVERLAY,
  layers: MapLayerInput = NO_LAYERS,
): MapView {
  const contested = new Set(map.regions.filter((r) => r.contested).map((r) => r.id));
  const pointOf = new Map(map.locations.map((l) => [l.id, l.point]));
  const here = place?.kind === 'node' ? place.location : null;
  const nodes = map.locations.map<NodeMarker>((l) => ({
    id: l.id,
    name: l.name,
    point: l.point,
    shape: nodeShape(l.kind, contested.has(l.region)),
    kind: l.kind,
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
  let trail: Trail | null = overlay.preview
    ? { kind: 'preview', points: overlay.preview.points }
    : null;
  if (place?.kind === 'node') {
    player = { point: place.point, label: locationName(place.location), moving: false };
  } else if (place?.kind === 'point') {
    const { x, y } = place.point;
    player = {
      point: place.point,
      label: `지도 위 (${Math.round(x)}, ${Math.round(y)})`,
      moving: false,
    };
  } else if (place?.kind === 'path') {
    const pct = Math.round(place.fraction * 100);
    const ends =
      place.from && place.to ? ` ${locationName(place.from)} → ${locationName(place.to)}` : '';
    player = { point: place.point, label: `이동 중${ends} ${pct}%`, moving: true };
    trail = { kind: 'active', points: place.path.points };
  } else if (place) {
    const pct = Math.round(place.fraction * 100);
    const what = place.moving ? '이동 중' : '경로 위에서 멈춤';
    player = {
      point: place.point,
      label: `${what} ${locationName(place.from)} → ${locationName(place.to)} ${pct}%`,
      moving: place.moving,
    };
  }
  const territories = layers.territory ? territoryShades(map, layers.world) : [];
  const fronts = layers.warFront ? frontMarkers(map, layers.world) : [];
  // A war's own marker is the front; its "!" pin would sit on the same spot.
  const atFront = warEventIds(fronts);
  const open: Incident[] = layers.incidents
    ? (layers.world?.events ?? []).filter((e) => !atFront.has(e.id))
    : [];
  return {
    territories,
    factions: legendFactions(territories),
    hasContested: territories.some((t) => t.contested),
    pins: incidentPins(map, open),
    fronts,
    party: layers.party ?? [],
    terrain: map.terrain ?? null,
    trail,
    target: overlay.target,
    nodes,
    routes,
    player,
  };
}
