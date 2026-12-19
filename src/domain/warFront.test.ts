import { describe, expect, it } from 'vitest';
import type { GameMap } from './map';
import type { SpecialAction } from './specialActions';
import {
  canJoin,
  frontMarkers,
  skirmishOffers,
  skirmishRejection,
  skirmishResult,
} from './warFront';
import type { WorldView } from './world';

const map = {
  regions: [{ id: 'r1', name: '협곡' }],
  locations: [],
  routes: [],
} as unknown as GameMap;
const site = {
  entry: { x: 60, y: 30 },
  stronghold: { x: 34, y: 52 },
  front_point: { x: 47, y: 41 },
  skirmish_range_km: 0.5,
};
const war = (over = {}) => ({
  event_id: 'e1',
  region_id: 'r1',
  attacker: 'a',
  defender: 'd',
  front: 0.5,
  site,
  phase: 1,
  next_phase_at_seconds: 100,
  slots_left: 2,
  ...over,
});
const world = (wars: unknown[] | undefined) =>
  ({
    factions: [{ id: 'a', name: '공격' }],
    territories: [],
    events: [],
    wars,
  }) as unknown as WorldView;
const join: SpecialAction = {
  id: 'sa_join_skirmish_e1',
  kind: 'event',
  label: '접전 참가',
  action_id: 'join_skirmish',
  target_id: 'e1',
  expires_at_seconds: 100,
};

describe('warFront', () => {
  it('draws only wars with a site, and nothing for an old server', () => {
    expect(frontMarkers(map, world(undefined))).toEqual([]);
    expect(frontMarkers(map, world([war({ site: undefined })]))).toEqual([]);
    const [m] = frontMarkers(map, world([war()]));
    expect(m).toMatchObject({
      regionName: '협곡',
      attackerName: '공격',
      defenderName: 'd',
      slotsLeft: 2,
    });
    expect(m!.headingDeg).toBeGreaterThan(0);
  });

  it('lists join offers until they expire; a full war cannot be joined', () => {
    expect(skirmishOffers([join], map, world([war()]), 50)).toHaveLength(1);
    expect(skirmishOffers([join], map, world([war()]), 100)).toEqual([]);
    expect(skirmishOffers([{ ...join, action_id: 'rest' }], map, world([war()]))).toEqual([]);
    const [full] = skirmishOffers([join], map, world([war({ slots_left: 0 })]));
    expect(canJoin(full!)).toBe(false);
    const [unknown] = skirmishOffers([join], map, world([]));
    expect(canJoin(unknown!)).toBe(true);
  });

  it('words the refusals shortly and keeps unknown messages', () => {
    expect(skirmishRejection('ENCOUNTER_LOCKED', 'x')).toBe('접전 중: 자리가 없다');
    expect(skirmishRejection('INVALID_ACTION', 'x')).toContain('멀다');
    expect(skirmishRejection('SOMETHING', 'server text')).toBe('server text');
  });

  it('picks the banner by result', () => {
    expect(skirmishResult('victory').banner).toBe('war_victory');
    expect(skirmishResult('defeat').banner).toBe('war_defeat');
    expect(skirmishResult('fled').banner).toBe('war_border_conflict');
  });
});
