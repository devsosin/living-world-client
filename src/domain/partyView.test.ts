import { describe, expect, it } from 'vitest';
import type { Party, PartyPlayer, PlayerView } from './party';
import type { WorldSnapshot } from './snapshot';
import {
  formatCountdown,
  hasRoom,
  inviteName,
  memberRows,
  moveSummary,
  onlineCount,
  partyPins,
  nearbyPlayers,
  partyPlayers,
  secondsLeft,
} from './partyView';

const member = (id: number, online = true) => ({
  character_ref: id,
  name: `m${id}`,
  online,
});
const party: Party = { id: 1, leader: 1, members: [member(1), member(2, false)] };
const player = (id: number): PartyPlayer => ({
  visibility: 'party',
  id,
  name: `m${id}`,
  job: 'adventurer',
  point: { x: 1, y: 2 },
  hp: 40,
  max_hp: 80,
  mp: 5,
  max_mp: 10,
  online: true,
});
const me = { id: 2, hp: 7, mp: 3, stats: { max_hp: 70, max_mp: 30 } };
const snapshot = (players?: PlayerView[]) =>
  ({ character: me, players }) as unknown as Pick<WorldSnapshot, 'character' | 'players'>;
const clock = { game_time_seconds: 0, time_scale: 6, server_time_ms: 10_000 };

describe('partyView', () => {
  it('marks the leader and the viewer and keeps join order', () => {
    const rows = memberRows(party, snapshot());
    expect(rows.map((r) => [r.isLeader, r.isMe, r.presence])).toEqual([
      [true, false, '접속 중'],
      [false, true, '오프라인'],
    ]);
    expect(onlineCount(party)).toBe(1);
  });

  it("takes other members' vitals from snapshot.players and the viewer's own from the character", () => {
    const unknown = { visibility: 'ghost' } as unknown as PlayerView;
    const rows = memberRows(party, snapshot([player(1), unknown]));
    expect(rows[0]?.vitals).toEqual({ hp: 40, max_hp: 80, mp: 5, max_mp: 10 });
    expect(rows[1]?.vitals).toEqual({ hp: 7, max_hp: 70, mp: 3, max_mp: 30 });
    expect(memberRows(party, snapshot())[0]?.vitals).toBeNull();
    expect(partyPlayers(snapshot([player(1), unknown]))).toHaveLength(1);
  });

  it('nearbyPlayers keeps only the coarse entries, and pins carry the exact HP', () => {
    const stranger = {
      visibility: 'nearby',
      name: '카이',
      job: '궁수',
      bearing: 'n',
      distance_km: 1.5,
    } as PlayerView;
    const unknown = { visibility: 'ghost' } as unknown as PlayerView;
    const players = [player(1), stranger, unknown];
    expect(nearbyPlayers({ players })).toEqual([stranger]);
    expect(nearbyPlayers({})).toEqual([]);
    expect(partyPins({ players }).map((p) => [p.hp, p.max_hp])).toEqual([[40, 80]]);
  });

  it('has room below four members', () => {
    expect(hasRoom(party)).toBe(true);
    expect(hasRoom({ ...party, members: [1, 2, 3, 4].map((i) => member(i)) })).toBe(false);
  });

  it('counts down from the snapshot clock, not the local wall clock', () => {
    // Snapshot read at server 10 s, arrived locally at 500; 2 s later 58 s of a 60 s invite remain.
    expect(secondsLeft(70_000, clock, 500, 2_500)).toBe(58);
    expect(secondsLeft(70_000, clock, 500, 500_000)).toBe(0);
    expect(secondsLeft(70_000, clock, 500, 0)).toBe(60);
  });

  it('formats m:ss and trims names', () => {
    expect(formatCountdown(42)).toBe('0:42');
    expect(formatCountdown(65)).toBe('1:05');
    expect(inviteName('  하린 ')).toBe('하린');
    expect(inviteName('   ')).toBeNull();
  });
});

describe('joint move view', () => {
  const base: Party = { id: 1, leader: 1, members: [member(1), member(2), member(3, false)] };
  const move = {
    move_id: 'pm_1',
    state: 'ready_check' as const,
    target: { x: 40.4, y: 41 },
    proposed_by: 1,
    mode: 'walk' as const,
    ready: [1],
    speed_kmh: 3.2,
    slowest: 2,
  };

  it('lists each member answer in join order; offline members are not waited for', () => {
    const s = moveSummary({ ...base, move }, 2)!;
    expect(s.rows.map((r) => [r.name, r.state, r.isMe])).toEqual([
      ['m1', 'ready', false],
      ['m2', 'waiting', true],
      ['m3', 'offline', false],
    ]);
    expect(s.iAmReady).toBe(false);
    expect(s.where).toBe('(40, 41)');
    expect(s.speed).toBe('3.2 km/h · m2 기준');
  });

  it('after departure lists who stayed behind', () => {
    const s = moveSummary(
      { ...base, move: { ...move, state: 'departed', participants: [1, 2] } },
      1,
    )!;
    expect(s.iTravel).toBe(true);
    expect(s.stayed).toEqual(['m3']);
  });

  it('no move, no summary; pins come from the party players of snapshot.players', () => {
    expect(moveSummary(base, 1)).toBeNull();
    expect(partyPins({})).toEqual([]);
    expect(partyPins({ players: [player(3)] }).map((p) => [p.name, p.point])).toEqual([
      ['m3', { x: 1, y: 2 }],
    ]);
  });
});
