import { describe, expect, it } from 'vitest';
import type { Party } from './party';
import {
  formatCountdown,
  freePlaces,
  inviteName,
  memberRows,
  moveSummary,
  onlineCount,
  partyPins,
  secondsLeft,
} from './partyView';

const member = (id: number, online = true) => ({
  character_ref: id,
  name: `m${id}`,
  online,
  hp_ratio: 1,
  mp_ratio: 1,
  ready: false,
});
const party: Party = { id: 1, leader: 1, members: [member(1), member(2, false)] };
const clock = { game_time_seconds: 0, time_scale: 6, server_time_ms: 10_000 };

describe('partyView', () => {
  it('marks the leader and the viewer and keeps join order', () => {
    const rows = memberRows(party, 2);
    expect(rows.map((r) => [r.isLeader, r.isMe, r.presence])).toEqual([
      [true, false, '접속 중'],
      [false, true, '오프라인'],
    ]);
    expect(onlineCount(party)).toBe(1);
  });

  it('counts waiting invites against the free places', () => {
    expect(freePlaces(party)).toBe(2);
    expect(
      freePlaces({ ...party, pending_invites: [{ invite_id: 1, to_name: 'a', expires_at_ms: 1 }] }),
    ).toBe(1);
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
  const base = {
    id: 1,
    leader: 1,
    members: [
      { ...member(1), ready: true },
      { ...member(2), ready: false },
      { ...member(3, false), pos: { x: 5, y: 6 } },
    ],
  };
  const move = {
    move_id: 'pm_1',
    state: 'ready_check' as const,
    target: { x: 40.4, y: 41 },
    proposed_by: 1,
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

  it('no move, no summary; pins skip the viewer and members without a position', () => {
    expect(moveSummary(base, 1)).toBeNull();
    expect(partyPins(base, 3)).toEqual([]);
    expect(partyPins(base, 2).map((p) => [p.name, p.online])).toEqual([['m3', false]]);
    expect(partyPins(null, 1)).toEqual([]);
  });
});
