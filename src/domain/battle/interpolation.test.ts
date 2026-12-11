import { frameProgress, interpolateUnits, lerpPos } from './interpolation';
import type { BattleFrame } from './types';

const frame = (tick: number, ...units: [number, [number, number]][]): BattleFrame => ({
  battle_id: 7,
  tick,
  events: [],
  units: units.map(([id, pos]) => ({ id, pos, hp: 10, mp: 0, cd: [], state: 'moving' })),
});

describe('battle interpolation', () => {
  it('blends positions by id and clamps t', () => {
    expect(lerpPos([0, 0], [10, 4], 0.5)).toEqual([5, 2]);
    expect(lerpPos([0, 0], [10, 4], 3)).toEqual([10, 4]);
    expect(lerpPos([0, 0], [10, 4], -1)).toEqual([0, 0]);
  });

  it('does not blend units new in the current frame, and without a previous frame', () => {
    const prev = frame(1, [1, [0, 0]]);
    const cur = frame(2, [1, [2, 0]], [2, [9, 9]]);
    expect(interpolateUnits(prev, cur, 0.5).map((u) => u.pos)).toEqual([
      [1, 0],
      [9, 9],
    ]);
    expect(interpolateUnits(null, cur, 0.5)).toBe(cur.units);
  });

  it('progress runs from receipt to the next tick', () => {
    expect(frameProgress(1100, 1000, 200)).toBe(0.5);
    expect(frameProgress(5000, 1000, 200)).toBe(1);
    expect(frameProgress(900, 1000, 200)).toBe(0);
  });
});
