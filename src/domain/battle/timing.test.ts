import { remainingSeconds, remainingTicks } from './timing';
import type { BattleStartInfo } from './types';

const start: BattleStartInfo = {
  battle_id: 1,
  map: { width: 24, height: 16 },
  tick_ms: 200,
  max_ticks: 150,
  units: [],
};

describe('battle timing', () => {
  it('counts down to the tick cap at the server tick period', () => {
    expect(remainingTicks(start, 30)).toBe(120);
    expect(remainingSeconds(start, 0)).toBe(30);
    expect(remainingSeconds(start, 100)).toBe(10);
  });

  it('never goes below zero', () => {
    expect(remainingTicks(start, 200)).toBe(0);
    expect(remainingSeconds(start, 200)).toBe(0);
  });
});
