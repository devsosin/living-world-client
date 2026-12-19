import { canEngage, type Nearby, type NearbyEntry } from './nearby';
import {
  attitudeTone,
  canApproach,
  directionText,
  entryTitle,
  groupNearby,
  nearbySummary,
  trendArrow,
} from './nearbyView';

const e = (over: Partial<NearbyEntry>): NearbyEntry => ({
  id: 'rm_1',
  kind: 'monster_group',
  tier: 'near',
  label: '고블린 무리',
  attitude: 'hostile',
  bearing: 'ne',
  distance_km: 1,
  ...over,
});
const nearby = (entries: NearbyEntry[]): Nearby => ({ radius_km: 3.5, entries, as_of_seconds: 1 });

describe('nearby view', () => {
  it('groups by tier, closest first; unknown tiers fall in far', () => {
    const g = groupNearby(
      nearby([
        e({ id: 'a', distance_km: 1.5 }),
        e({ id: 'b', distance_km: 0.5 }),
        e({ id: 'c', tier: 'sign', distance_km: 4 }),
        e({ id: 'd', tier: 'distant', distance_km: 3 }),
      ]),
    );
    expect(g.near.map((x) => x.id)).toEqual(['b', 'a']);
    expect(g.far.map((x) => x.id)).toEqual(['d']);
    expect(g.sign.map((x) => x.id)).toEqual(['c']);
    expect(groupNearby(undefined)).toEqual({ near: [], far: [], sign: [] });
  });

  it('summarises the list: count and hostile count', () => {
    expect(nearbySummary(undefined)).toBe('주변 없음');
    expect(nearbySummary(nearby([]))).toBe('주변 없음');
    const list = [e({}), e({ attitude: 'neutral' }), e({ attitude: 'friendly' })];
    expect(nearbySummary(nearby(list))).toBe('주변 3 · 적대 1');
    expect(nearbySummary(nearby([e({ attitude: 'neutral' })]))).toBe('주변 1');
  });

  it('formats direction, title and trend', () => {
    expect(directionText({ bearing: 'ne', distance_km: 1.5 })).toBe('북동 1.5 km');
    expect(directionText({ bearing: 's', distance_km: 3 })).toBe('남 3 km');
    expect(directionText({ bearing: 'up', distance_km: 1 })).toBe('up 1 km');
    expect(entryTitle({ label: '고블린 무리', size: 'few' })).toBe('고블린 무리 · 소수');
    expect(entryTitle({ label: '발자국' })).toBe('발자국');
    expect(trendArrow('approaching')).toBe('↘');
    expect(trendArrow(undefined)).toBe('');
    expect(trendArrow('sideways')).toBe('');
  });

  it('tones fall back to unknown; approach follows the server', () => {
    expect(attitudeTone('hostile')).toBe('hostile');
    expect(attitudeTone('curious')).toBe('unknown');
    expect(canApproach(['rest', 'approach_nearby'])).toBe(true);
    expect(canApproach(['rest'])).toBe(false);
  });
});

describe('canEngage', () => {
  it("is the server's engageable unless another player's fight holds the entry", () => {
    expect(canEngage({ engageable: true })).toBe(true);
    expect(canEngage({ engageable: true, engaged: true })).toBe(false);
    expect(canEngage({ engaged: true })).toBe(false);
    expect(canEngage({})).toBe(false);
  });
});
