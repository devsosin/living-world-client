import { describe, expect, it } from 'vitest';
import type { GameMap } from './map';
import { incidentPins, legendFactions, regionCentre, territoryShades } from './territoryView';
import type { Incident, WorldView } from './world';

const map = {
  regions: [
    { id: 'a', name: '가', danger: 1, contested: false, area: [{ x: [0, 9], y: [0, 4] }] },
    {
      id: 'b',
      name: '나',
      danger: 1,
      contested: true,
      area: [
        { x: [10, 19], y: [0, 9] },
        { x: [10, 12], y: [10, 12] },
      ],
    },
    { id: 'c', name: '다', danger: 1, contested: false },
  ],
  locations: [],
  routes: [],
} as GameMap;

const world: WorldView = {
  factions: [
    { id: 'k', name: '왕국', food: 0, troops: 0, diplomacy: {} },
    { id: 'o', name: '오크', food: 0, troops: 0, diplomacy: {} },
  ],
  territories: [
    { region_id: 'a', controller: 'k', stability: 80, contested: false, garrison: 1 },
    { region_id: 'b', controller: 'o', stability: 40, contested: true, garrison: 1 },
    { region_id: 'c', controller: 'o', stability: 40, contested: false, garrison: 1 },
    { region_id: 'zz', controller: 'k', stability: 40, contested: false, garrison: 1 },
  ],
  events: [],
};

const incident = (over: Partial<Incident>): Incident => ({
  id: 'e1',
  template: 't',
  state: 'active',
  region_id: 'a',
  factions: [],
  title: '사건',
  deadline_game_seconds: 1,
  progress: 0,
  my_contribution: null,
  ...over,
});

describe('territoryShades', () => {
  it('paints regions that have an area and a territory, with the controller and contested flag', () => {
    const shades = territoryShades(map, world);
    expect(shades.map((s) => s.regionId)).toEqual(['a', 'b']);
    expect(shades[0]).toMatchObject({ controllerName: '왕국', slot: 0, contested: false });
    expect(shades[1]).toMatchObject({ controllerName: '오크', slot: 1, contested: true });
    expect(shades[1]?.rects[0]).toEqual({ x: 10, y: 0, width: 10, height: 10 });
  });

  it('changes when the controller changes', () => {
    const flipped: WorldView = {
      ...world,
      territories: [{ ...world.territories[1]!, controller: 'k', contested: false }],
    };
    expect(territoryShades(map, flipped)[0]).toMatchObject({
      controller: 'k',
      slot: 0,
      contested: false,
    });
  });

  it('shows an unknown controller as sent, on the last palette slot', () => {
    const w: WorldView = {
      ...world,
      territories: [
        { region_id: 'a', controller: 'new_faction', stability: 1, contested: false, garrison: 0 },
      ],
    };
    expect(territoryShades(map, w)[0]).toMatchObject({ controllerName: 'new_faction', slot: 3 });
  });

  it('is empty without a world block', () => {
    expect(territoryShades(map, undefined)).toEqual([]);
  });

  it('lists each controller once in the legend', () => {
    const w: WorldView = { ...world, territories: [world.territories[0]!, world.territories[0]!] };
    expect(legendFactions(territoryShades(map, w)).map((l) => l.name)).toEqual(['왕국']);
  });
});

describe('incidentPins', () => {
  it('pins open events at the region centre and skips resolved ones and regions without area', () => {
    const pins = incidentPins(map, [
      incident({ id: 'e1' }),
      incident({ id: 'e2', state: 'proposed' }),
      incident({ id: 'e3', state: 'resolved' }),
      incident({ id: 'e4', region_id: 'c' }),
    ]);
    expect(pins.map((p) => p.id)).toEqual(['e1', 'e2']);
    expect(pins[0]?.point).toEqual({ x: 5, y: 2.5 });
    expect(pins[1]?.point).toEqual({ x: 9, y: 2.5 });
    expect(pins[1]?.active).toBe(false);
  });

  it('regionCentre is the bounding box centre', () => {
    expect(regionCentre([])).toBeNull();
  });
});
