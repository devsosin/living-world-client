import { describe, expect, it } from 'vitest';
import type { Party } from './party';
import {
  formatCountdown,
  freePlaces,
  inviteName,
  memberRows,
  onlineCount,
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
