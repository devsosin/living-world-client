import { applyDelta } from './delta';
import type { BattleDelta, BattleFrame, BattleStartInfo } from './types';

const start: BattleStartInfo = {
  battle_id: 7,
  map: { width: 48, height: 32 },
  tick_ms: 200,
  max_ticks: 100,
  units: [
    { id: 10, side: 'allied', is_player: true, max_hp: 60, max_mp: 10 },
    { id: 11, side: 'hostile', is_player: false, max_hp: 30, max_mp: 0 },
    { id: 12, side: 'hostile', is_player: false, max_hp: 30, max_mp: 0 },
  ],
};
const base: BattleFrame = {
  battle_id: 7,
  tick: 12,
  units: [
    { id: 10, pos: [8, 8], hp: 60, mp: 10, cd: [], state: 'idle' },
    { id: 11, pos: [9.9, 8], hp: 30, mp: 0, cd: [{ skill: 'bite', ticks: 3 }], state: 'idle' },
    { id: 12, pos: [20, 8], hp: 30, mp: 0, cd: [], state: 'moving' },
  ],
  events: [{ type: 'defeated', unit: 99 }],
  available_actions: [{ action_id: 'tame', targets: [11], enabled: true }],
};
const delta = (patch: Partial<BattleDelta>): BattleDelta => ({
  battle_id: 7,
  tick: 13,
  units: [],
  cd: [],
  events: [],
  ...patch,
});

describe('applyDelta', () => {
  it('changes only the listed units: x/y are hundredths, state is the code', () => {
    const f = applyDelta(start, base, delta({ units: [[0, 850, 800, 52, 10, 2]] }));
    expect(f.tick).toBe(13);
    expect(f.units[0]).toEqual({
      id: 10,
      pos: [8.5, 8],
      hp: 52,
      mp: 10,
      cd: [],
      state: 'attacking',
    });
    expect(f.units[1]).toBe(base.units[1]);
    expect(f.units[2]).toBe(base.units[2]);
    expect(base.units[0]!.hp).toBe(60); // the previous frame is not edited
  });

  it('keeps cooldowns unless the delta lists the unit; an empty list ends them', () => {
    const moved = applyDelta(start, base, delta({ units: [[1, 1000, 800, 30, 0, 1]] }));
    expect(moved.units[1]!.cd).toEqual([{ skill: 'bite', ticks: 3 }]);
    const set = applyDelta(
      start,
      base,
      delta({
        cd: [
          [2, [{ skill: 'howl', ticks: 2 }]],
          [1, []],
        ],
      }),
    );
    expect(set.units[2]!.cd).toEqual([{ skill: 'howl', ticks: 2 }]);
    expect(set.units[1]!.cd).toEqual([]);
  });

  it('takes events from the delta and carries the available actions over', () => {
    const ev = { type: 'defeated', unit: 12 } as const;
    const f = applyDelta(start, base, delta({ events: [ev] }));
    expect(f.events).toEqual([ev]);
    expect(f.available_actions).toBe(base.available_actions);
  });

  it('shows state 6 as withdrawn, an unknown code as idle, and skips unknown slots', () => {
    const f = applyDelta(
      start,
      base,
      delta({
        units: [
          [1, 0, 0, 30, 0, 6],
          [2, 0, 0, 30, 0, 77],
          [9, 0, 0, 1, 0, 0],
        ],
      }),
    );
    expect(f.units.map((u) => u.state)).toEqual(['idle', 'withdrawn', 'idle']);
    expect(f.units).toHaveLength(3);
  });

  it('appends a unit the baseline did not have', () => {
    const thin: BattleFrame = { ...base, units: base.units.slice(0, 1) };
    const f = applyDelta(start, thin, delta({ units: [[2, 500, 600, 30, 0, 1]] }));
    expect(f.units.map((u) => u.id)).toEqual([10, 12]);
    expect(f.units[1]!.pos).toEqual([5, 6]);
  });
});
