import type { GameMap } from './map';
import type { NearbyEntry } from './nearby';
import {
  kingdomRegionIds,
  layoutMarkers,
  outskirtsSceneId,
  placeMarker,
  sceneIdFor,
  terrainAt,
  type RingBox,
} from './sceneView';

const box: RingBox = { cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.3 };
const north = { kind: 'north' } as const;
const e = (over: Partial<NearbyEntry>): NearbyEntry => ({
  id: 'rm_1',
  kind: 'monster_group',
  tier: 'near',
  label: 'x',
  attitude: 'hostile',
  bearing: 'n',
  distance_km: 1,
  ...over,
});

describe('placeMarker', () => {
  it('north frame: north is up, east is right, south is down', () => {
    const n = placeMarker('n', 'near', north, box)!;
    const ea = placeMarker('e', 'near', north, box)!;
    const s = placeMarker('s', 'near', north, box)!;
    expect(n.x).toBeCloseTo(0.5);
    expect(n.y).toBeCloseTo(0.5 - 0.35 * 0.3);
    expect(ea.x).toBeCloseTo(0.5 + 0.35 * 0.4);
    expect(ea.y).toBeCloseTo(0.5);
    expect(s.y).toBeGreaterThan(0.5);
  });

  it('rings grow outward: near < far < sign', () => {
    const y = (t: 'near' | 'far' | 'sign') => placeMarker('n', t, north, box)!.y;
    expect(y('near')).toBeGreaterThan(y('far'));
    expect(y('far')).toBeGreaterThan(y('sign'));
  });

  it('heading frame: the heading is up, its right-hand side is right, behind is down', () => {
    const f = { kind: 'heading', degrees: 90 } as const; // walking east
    expect(placeMarker('e', 'far', f, box)!.y).toBeLessThan(0.5);
    expect(placeMarker('s', 'far', f, box)!.x).toBeGreaterThan(0.5);
    expect(placeMarker('n', 'far', f, box)!.x).toBeLessThan(0.5);
    expect(placeMarker('w', 'far', f, box)!.y).toBeGreaterThan(0.5);
  });

  it('unknown bearing has no place, unknown tier uses the far ring', () => {
    expect(placeMarker('up', 'near', north, box)).toBeNull();
    expect(placeMarker('n', 'weird', north, box)!.y).toBeCloseTo(
      placeMarker('n', 'far', north, box)!.y,
    );
  });
});

describe('layoutMarkers', () => {
  it('spreads same-bearing markers and folds more than 3 into +N', () => {
    const list = [1, 2, 3, 4, 5].map((i) => e({ id: `rm_${i}`, distance_km: i }));
    const { markers, overflow } = layoutMarkers(list, north, box);
    expect(markers.map((m) => m.entry.id)).toEqual(['rm_1', 'rm_2', 'rm_3']);
    expect(new Set(markers.map((m) => m.x.toFixed(3))).size).toBe(3);
    expect(overflow).toHaveLength(1);
    expect(overflow[0]!.count).toBe(2);
  });

  it('skips "here" entries and unknown bearings', () => {
    const { markers } = layoutMarkers(
      [e({ id: 'a', distance_km: 0 }), e({ id: 'b', bearing: 'up' }), e({ id: 'c' })],
      north,
      box,
    );
    expect(markers.map((m) => m.entry.id)).toEqual(['c']);
  });

  it('maxTotal keeps the close fight first, then hostile, traces, places', () => {
    const list = [
      e({ id: 'npc', kind: 'traveller', attitude: 'friendly', bearing: 'e' }),
      e({ id: 'sign', kind: 'sign', tier: 'sign', attitude: 'unknown', bearing: 's' }),
      e({ id: 'fight', engageable: true, bearing: 'w' }),
    ];
    const { markers } = layoutMarkers(list, north, box, { maxTotal: 2 });
    expect(markers.map((m) => m.entry.id).sort()).toEqual(['fight', 'sign']);
  });
});

const map = (terrain: GameMap['terrain']): GameMap => ({
  terrain,
  regions: [],
  locations: [],
  routes: [],
});

describe('sceneIdFor', () => {
  const m = map({
    size: 100,
    base: 'plain',
    rects: [
      { terrain: 'forest', x: [10, 20], y: [10, 20] },
      { terrain: 'water', x: [50, 60], y: [50, 60] },
      { terrain: 'forest', x: [12, 14], y: [12, 14] },
    ],
  });

  it('reads the terrain under the point, later rects covering earlier ones', () => {
    expect(terrainAt(m, { x: 15.4, y: 15 })).toBe('forest');
    expect(terrainAt(m, { x: 5, y: 5 })).toBe('plain');
  });

  it('maps terrain to a scene, water and its bank to the shore', () => {
    expect(sceneIdFor(m, { x: 15, y: 15 })).toBe('scene_terrain_forest_01');
    expect(sceneIdFor(m, { x: 55, y: 55 })).toBe('scene_terrain_waterside_01');
    expect(sceneIdFor(m, { x: 48.5, y: 55 })).toBe('scene_terrain_waterside_01');
    expect(sceneIdFor(m, { x: 80, y: 80 })).toBe('scene_terrain_plain_01');
  });

  it('trade road and dungeon locations win over the terrain; no terrain layer = no scene', () => {
    expect(sceneIdFor(m, { x: 15, y: 15 }, 'trade_road')).toBe('scene_terrain_trade_road_01');
    expect(sceneIdFor(m, { x: 15, y: 15 }, 'dungeon')).toBe('scene_terrain_dungeon_01');
    expect(sceneIdFor(map(undefined), { x: 1, y: 1 })).toBeNull();
    expect(sceneIdFor(map(undefined), { x: 1, y: 1 }, 'dungeon')).toBe('scene_terrain_dungeon_01');
  });
});

describe('outskirtsSceneId (D-119 B: 10 km, D-120 A: by heading)', () => {
  const m: GameMap = {
    terrain: { size: 100, base: 'plain', rects: [] },
    regions: [],
    routes: [],
    locations: [
      {
        id: 'gate',
        name: '성문',
        region: 'arden_kingdom',
        kind: 'settlement',
        danger: 0,
        encounter_table: null,
        point: { x: 30, y: 70 },
      },
      {
        id: 'camp',
        name: '야영지',
        region: 'gray_borderlands',
        kind: 'settlement',
        danger: 0,
        encounter_table: null,
        point: { x: 60, y: 70 },
      },
    ],
  };
  const S = 180;
  const W = 270;
  const N = 0;
  const E = 90;

  it('coming down from the north (more south than west) shows 01', () => {
    expect(outskirtsSceneId(m, { x: 30, y: 62 }, S)).toBe('scene_kingdom_outskirts_01');
  });

  it('coming in from the east (more west than south) shows 02', () => {
    expect(outskirtsSceneId(m, { x: 38, y: 70 }, W)).toBe('scene_kingdom_outskirts_02');
  });

  it('walking away, or sideways, shows no outskirts', () => {
    expect(outskirtsSceneId(m, { x: 30, y: 62 }, N)).toBeNull();
    expect(outskirtsSceneId(m, { x: 38, y: 70 }, E)).toBeNull();
    expect(outskirtsSceneId(m, { x: 38, y: 62 }, 135 + 0)).toBeNull();
  });

  it('reads the kingdom flag of regions: a flagged region replaces the fallback', () => {
    const flagged: GameMap = {
      ...m,
      regions: [
        { id: 'arden_kingdom', name: 'a', danger: 1, contested: false, kingdom: false },
        { id: 'gray_borderlands', name: 'g', danger: 4, contested: true, kingdom: true },
      ],
    };
    expect(kingdomRegionIds(flagged)).toEqual(['gray_borderlands']);
    expect(outskirtsSceneId(flagged, { x: 30, y: 62 }, S)).toBeNull();
    expect(outskirtsSceneId(flagged, { x: 60, y: 62 }, S)).toBe('scene_kingdom_outskirts_01');
  });

  it('without the field anywhere (older server) the fallback region still counts', () => {
    expect(kingdomRegionIds(m)).toEqual(['arden_kingdom']);
  });

  it('only within 10 km, and only for kingdom settlements', () => {
    expect(outskirtsSceneId(m, { x: 30, y: 59 }, S)).toBeNull();
    expect(outskirtsSceneId(m, { x: 30, y: 60.5 }, S)).not.toBeNull();
    expect(outskirtsSceneId(m, { x: 55, y: 70 }, E)).toBeNull();
  });

  it('standing still (no heading) shows none', () => {
    expect(outskirtsSceneId(m, { x: 30, y: 65 }, null)).toBeNull();
  });
});
