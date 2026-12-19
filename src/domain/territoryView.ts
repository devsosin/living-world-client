import type { GameMap, MapPoint, Region } from './map';
import type { FactionId, Incident, WorldView } from './world';
import { isIncidentActive } from './world';

/** A rectangle in map units (cell ranges are inclusive, so width = max - min + 1). */
export interface MapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One region painted with its controller (from the snapshot's `world.territories`). */
export interface TerritoryShade {
  regionId: string;
  regionName: string;
  controller: FactionId;
  controllerName: string;
  /** Stable index into the faction palette (order in `world.factions`; unknown ids get the last slot). */
  slot: number;
  contested: boolean;
  rects: MapRect[];
}

export interface IncidentPin {
  id: string;
  title: string;
  regionName: string;
  point: MapPoint;
  active: boolean;
}

export interface LegendFaction {
  faction: FactionId;
  name: string;
  slot: number;
}

/** Palette slots available to the renderer; more factions than this share the last slot. */
export const FACTION_SLOTS = 4;

export function factionSlot(world: WorldView, faction: FactionId): number {
  const i = world.factions.findIndex((f) => f.id === faction);
  return Math.min(i < 0 ? FACTION_SLOTS - 1 : i, FACTION_SLOTS - 1);
}

function areaRects(area: NonNullable<Region['area']>): MapRect[] {
  return area.map((a) => ({
    x: a.x[0],
    y: a.y[0],
    width: a.x[1] - a.x[0] + 1,
    height: a.y[1] - a.y[0] + 1,
  }));
}

/**
 * Regions painted by controller. A region without `area` (older server) or without a territory
 * entry is not painted; an unknown controller id is shown as sent. Contested comes from the
 * territory (server state), not from the static region.
 */
export function territoryShades(map: GameMap, world: WorldView | undefined): TerritoryShade[] {
  if (!world) return [];
  const regions = new Map(map.regions.map((r) => [r.id, r]));
  return world.territories.flatMap<TerritoryShade>((t) => {
    const region = regions.get(t.region_id);
    if (!region?.area || region.area.length === 0) return [];
    const name = world.factions.find((f) => f.id === t.controller)?.name ?? t.controller;
    return [
      {
        regionId: t.region_id,
        regionName: region.name,
        controller: t.controller,
        controllerName: name,
        slot: factionSlot(world, t.controller),
        contested: t.contested,
        rects: areaRects(region.area),
      },
    ];
  });
}

/** Controllers present on the map, once each, for the legend. */
export function legendFactions(shades: readonly TerritoryShade[]): LegendFaction[] {
  const seen = new Map<FactionId, LegendFaction>();
  for (const s of shades) {
    if (!seen.has(s.controller)) {
      seen.set(s.controller, { faction: s.controller, name: s.controllerName, slot: s.slot });
    }
  }
  return [...seen.values()];
}

/** Centre of a region's area (bounding box), where its event pin goes. */
export function regionCentre(rects: readonly MapRect[]): MapPoint | null {
  if (rects.length === 0) return null;
  const x0 = Math.min(...rects.map((r) => r.x));
  const y0 = Math.min(...rects.map((r) => r.y));
  const x1 = Math.max(...rects.map((r) => r.x + r.width));
  const y1 = Math.max(...rects.map((r) => r.y + r.height));
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}

/** One pin per open (active or foretold) event: at the server's `site.point` when it sent one, else at its region's centre (several in one region fan out sideways). */
export function incidentPins(map: GameMap, incidents: readonly Incident[]): IncidentPin[] {
  const perRegion = new Map<string, number>();
  return incidents.flatMap<IncidentPin>((e) => {
    const region = map.regions.find((r) => r.id === e.region_id);
    if (e.state !== 'active' && e.state !== 'proposed') return [];
    if (e.site)
      return [
        {
          id: e.id,
          title: e.title,
          regionName: region?.name ?? e.region_id,
          point: e.site.point,
          active: isIncidentActive(e),
        },
      ];
    if (!region?.area) return [];
    const centre = regionCentre(areaRects(region.area));
    if (!centre) return [];
    const n = perRegion.get(e.region_id) ?? 0;
    perRegion.set(e.region_id, n + 1);
    return [
      {
        id: e.id,
        title: e.title,
        regionName: region.name,
        point: { x: centre.x + n * 4, y: centre.y },
        active: isIncidentActive(e),
      },
    ];
  });
}
