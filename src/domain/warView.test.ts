import type { WorldEvent } from './events';
import { clampPercent, warOutcomeLabel, wars } from './warView';

const side = (faction: string, troops: number) => ({ faction, troops, morale: 50, losses: 1 });
const report = (seq: number, phase: number, status: string, eventId = 'evt_3'): WorldEvent =>
  ({
    seq,
    state_version: seq,
    text: `단계 ${phase}`,
    kind: 'war_report',
    payload: {
      event_id: eventId,
      phase,
      sides: [side('a', 10), side('b', 9)],
      front: 0.5,
      status,
      ...(status === 'ended' ? { outcome: 'occupied' } : {}),
    },
  }) as WorldEvent;

describe('wars', () => {
  it('groups by event and orders phases even when delivered out of order', () => {
    const [w] = wars([report(5, 4, 'ended'), report(3, 2, 'ongoing'), report(3, 2, 'ongoing')]);
    expect(w!.phases.map((p) => p.phase)).toEqual([2, 4]);
    expect(w!.latest.phase).toBe(4);
    expect(w!.ended).toBe(true);
  });

  it('keeps separate wars apart, newest first, and ignores other kinds', () => {
    const log = [report(1, 1, 'ongoing', 'x'), report(2, 1, 'ongoing', 'y')];
    expect(wars(log).map((w) => w.eventId)).toEqual(['y', 'x']);
    expect(wars([])).toEqual([]);
  });

  it('links the territory change caused by the war', () => {
    const change = {
      seq: 6,
      state_version: 6,
      text: 't',
      kind: 'territory_changed',
      payload: { region_id: 'r', from: 'b', to: 'a', cause: 'evt_3' },
    } as WorldEvent;
    expect(wars([report(5, 4, 'ended'), change])[0]!.territoryChange).toEqual({
      regionId: 'r',
      from: 'b',
      to: 'a',
    });
  });

  it('labels outcomes, falling back to the raw value', () => {
    expect(warOutcomeLabel('defense_held')).toBe('방어 성공');
    expect(warOutcomeLabel('truce')).toBe('휴전');
    expect(warOutcomeLabel('mystery')).toBe('mystery');
  });

  it('clamps bar values', () => {
    expect(clampPercent(1.4, 1)).toBe(100);
    expect(clampPercent(-1, 100)).toBe(0);
    expect(clampPercent(0.9, 1)).toBe(90);
  });
});
