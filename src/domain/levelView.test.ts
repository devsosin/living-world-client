import { expProgress, levelText } from './levelView';

describe('level view', () => {
  it('marks the cap the server sent, and never invents one', () => {
    expect(levelText({ level: 34 })).toBe('Lv.34');
    expect(levelText({ level: 1000, level_cap: 2000 })).toBe('Lv.1,000');
    expect(levelText({ level: 999, level_cap: 999 })).toBe('Lv.999 (최고)');
  });

  it('measures progress inside the level with compact numbers', () => {
    const p = expProgress({
      exp: 132_400_000,
      level: 998,
      level_cap: 999,
      exp_level_start: 132_286_031,
      exp_next_level: 132_634_532,
    });
    expect(p?.into).toBe(113_969);
    expect(p?.span).toBe(348_501);
    expect(p?.text).toBe('11.4만 / 34.85만');
    expect(p?.spoken).toBe('경험치 113,969 / 348,501');
  });

  it('keeps the bar inside the level', () => {
    const base = { level: 3, exp_level_start: 100, exp_next_level: 200 };
    expect(expProgress({ ...base, exp: 50 })?.into).toBe(0);
    expect(expProgress({ ...base, exp: 500 })?.into).toBe(100);
  });

  it('has no bar at the cap or without thresholds', () => {
    const base = { exp: 5, level: 3, exp_level_start: 0, exp_next_level: 10 };
    expect(expProgress({ ...base, level_cap: 3 })).toBeNull();
    expect(expProgress({ ...base, exp_next_level: null })).toBeNull();
    expect(expProgress({ exp: 5, level: 3 })).toBeNull();
  });
});
