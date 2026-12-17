import { expProgress, levelText } from './levelView';

describe('level view', () => {
  it('groups the level and adds no cap marker', () => {
    expect(levelText({ level: 34 })).toBe('Lv.34');
    expect(levelText({ level: 1000 })).toBe('Lv.1,000');
    expect(levelText({ level: 999 })).toBe('Lv.999');
  });

  it('measures progress inside the level with compact numbers', () => {
    const p = expProgress({
      exp: 855_000_000,
      level: 998,
      level_cap: 999,
      exp_level_start: 853_392_343,
      exp_next_level: 855_934_924,
    });
    expect(p?.into).toBe(1_607_657);
    expect(p?.span).toBe(2_542_581);
    expect(p?.text).toBe('160.77만 / 254.26만');
    expect(p?.spoken).toBe('경험치 1,607,657 / 2,542,581');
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
