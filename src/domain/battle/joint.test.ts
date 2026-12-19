import { battleNames } from './names';
import {
  contributionRows,
  isJointBattle,
  jointRoster,
  myRewardLines,
  partnerUnits,
  playerUnitOf,
} from './joint';
import { BattleFocus } from './focus';
import type { BattleFrame, BattleStartInfo, PartyEnd } from './types';

const start: BattleStartInfo = {
  battle_id: 9,
  map: { width: 24, height: 16 },
  tick_ms: 200,
  max_ticks: 150,
  units: [
    { id: 1, side: 'allied', is_player: true, owner: 100, max_hp: 60, max_mp: 20 },
    { id: 2, side: 'allied', is_player: true, owner: 201, max_hp: 50, max_mp: 20 },
    { id: 3, side: 'allied', is_player: false, owner: 201, max_hp: 30, max_mp: 0 },
    { id: 11, side: 'hostile', is_player: false, max_hp: 40, max_mp: 0 },
  ],
};
const solo: BattleStartInfo = {
  ...start,
  units: [
    { id: 1, side: 'allied', is_player: true, max_hp: 60, max_mp: 20 },
    { id: 11, side: 'hostile', is_player: false, max_hp: 40, max_mp: 0 },
  ],
};
const frame: BattleFrame = {
  battle_id: 9,
  tick: 4,
  units: [
    { id: 1, pos: [4, 4], hp: 60, mp: 20, cd: [], state: 'moving' },
    { id: 2, pos: [4, 8], hp: 12, mp: 8, cd: [], state: 'casting' },
    { id: 3, pos: [5, 8], hp: 30, mp: 0, cd: [], state: 'idle' },
    { id: 11, pos: [19, 8], hp: 40, mp: 0, cd: [], state: 'idle' },
  ],
  events: [{ type: 'skill_used', unit: 2, skill: 'fireball' }],
};

describe('joint battle helpers', () => {
  it('knows a joint battle by its player units, not by owner alone', () => {
    expect(isJointBattle(start)).toBe(true);
    expect(isJointBattle(solo)).toBe(false);
  });

  it("picks the viewer's own player unit by owner, other members' as partners", () => {
    expect(playerUnitOf(start, 100)?.id).toBe(1);
    expect(playerUnitOf(start, 201)?.id).toBe(2);
    expect(partnerUnits(start, 100).map((u) => u.id)).toEqual([2]);
    expect(partnerUnits(start, 201).map((u) => u.id)).toEqual([1]);
  });

  it('keeps the one-player behaviour: no owner means the first player unit is mine, no partners', () => {
    expect(playerUnitOf(solo, 5)?.id).toBe(1);
    expect(partnerUnits(solo, 5)).toEqual([]);
    expect(playerUnitOf(solo)?.id).toBe(1);
  });

  it('names the other members from the party list, and the viewer from their own name', () => {
    const names = battleNames(start, {
      playerName: '나비',
      me: 100,
      members: [
        { character_ref: 100, name: '나비' },
        { character_ref: 201, name: '하린' },
      ],
    });
    expect(names.get(1)).toBe('나비');
    expect(names.get(2)).toBe('하린');
    expect(battleNames(start, { me: 100 }).get(2)).toBe('동료');
  });

  it('builds the roster: viewer first, state and the skill used this tick', () => {
    const rows = jointRoster(start, frame, 201, (u) => `u${u.id}`);
    expect(rows.map((r) => [r.unitId, r.mine, r.state, r.skill])).toEqual([
      [2, true, 'casting', 'fireball'],
      [1, false, 'moving', null],
    ]);
    const down = jointRoster(
      start,
      {
        ...frame,
        units: frame.units.map((u) => (u.id === 1 ? { ...u, hp: 0, state: 'defeated' } : u)),
      },
      100,
      () => 'x',
    );
    expect(down[0]).toMatchObject({ mine: true, out: true, autopilot: false });
    const auto = jointRoster(
      start,
      { ...frame, units: frame.units.map((u) => (u.id === 1 ? { ...u, autopilot: true } : u)) },
      201,
      () => 'x',
    );
    expect(auto.map((r) => [r.unitId, r.autopilot])).toEqual([
      [2, false],
      [1, true],
    ]);
  });

  it('keeps partners readable in a crowd like a notable unit', () => {
    const crowd: BattleStartInfo = {
      ...start,
      units: [
        ...start.units,
        ...Array.from({ length: 40 }, (_, i) => ({
          id: 100 + i,
          side: 'hostile' as const,
          is_player: false,
          max_hp: 10,
          max_mp: 0,
        })),
      ],
    };
    const focus = new BattleFocus(crowd, 100);
    expect(focus.bubbleRank(1, [0, 0], undefined)).toBe(0);
    expect(focus.bubbleRank(2, [0, 0], undefined)).toBe(1);
    expect(focus.bubbleRank(100, [0, 0], undefined)).toBeNull();
  });
});

describe('party result', () => {
  const party: PartyEnd = {
    sharers: 5,
    contributions: [
      { character: 201, damage_dealt: 80, damage_taken: 5, participated: true },
      { character: 100, damage_dealt: 40, damage_taken: 20, participated: true },
      { character: 202, damage_dealt: 0, damage_taken: 0, participated: false },
    ],
    my_reward: { experience: 18, gold: 7, drops: [] },
  };

  it('orders me first, scales bars to the party best and flags who did not take part', () => {
    const rows = contributionRows(party, 100, (c) => `c${c}`);
    expect(rows.map((r) => r.character)).toEqual([100, 201, 202]);
    expect(rows[0]).toMatchObject({ mine: true, maxDealt: 80, maxTaken: 20 });
    expect(rows[2]?.participated).toBe(false);
  });

  it('lists only what I got, without zero amounts', () => {
    expect(myRewardLines(party)).toEqual(['경험치 +18', '골드 +7']);
    expect(myRewardLines({ ...party, my_reward: undefined })).toEqual([]);
    expect(myRewardLines({ ...party, my_reward: { experience: 0, gold: 0, drops: [] } })).toEqual([
      '얻은 것은 없다',
    ]);
  });
});
