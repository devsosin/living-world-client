import {
  allocationPresets,
  attributeText,
  clampAmount,
  levelJumpText,
  partLabel,
  partValueText,
  statComposition,
} from './statView';

describe('stat view rules', () => {
  it('offers presets below the unspent count and always "전부"', () => {
    expect(allocationPresets(1).map((p) => p.amount)).toEqual([1]);
    expect(allocationPresets(3).map((p) => p.amount)).toEqual([1, 3]);
    expect(allocationPresets(998).map((p) => p.label)).toEqual(['+1', '+10', '+100', '전부 (998)']);
    expect(allocationPresets(100).map((p) => p.amount)).toEqual([1, 10, 100]);
  });

  it('keeps a typed amount between 1 and the unspent points', () => {
    expect(clampAmount(Number.NaN, 5)).toBe(1);
    expect(clampAmount(0, 5)).toBe(1);
    expect(clampAmount(-3, 5)).toBe(1);
    expect(clampAmount(7.9, 5)).toBe(5);
    expect(clampAmount(4.9, 5)).toBe(4);
    expect(clampAmount(3, 0)).toBe(0);
  });

  it('writes values with grouping and percent units', () => {
    expect(attributeText('max_hp', 12062)).toBe('12,062');
    expect(attributeText('attack_speed', 125)).toBe('125%');
    expect(attributeText('crit_chance', 35.7)).toBe('35.7%');
    expect(partValueText('attack', -2)).toBe('-2');
    expect(partValueText('attack_speed', 6)).toBe('+6%');
  });

  it('labels the sources without ever showing a raw id', () => {
    expect(partLabel({ source: 'stat', ref: 'str', value: 1 }, undefined)).toBe('힘 기본식');
    expect(partLabel({ source: 'mastery', ref: 'weapon_sword', value: 1 }, undefined)).toBe(
      '검 숙련',
    );
    expect(partLabel({ source: 'passive', ref: 'zzz', value: 1 }, undefined)).toBe('단련 활동');
    expect(partLabel({ source: 'gear', ref: 'zzz', value: 1 }, undefined)).toBe(
      '장비 알 수 없는 아이템',
    );
  });

  it('describes a stat and a level jump', () => {
    expect(
      statComposition({ id: 'str', total: 9, base: 6, growth: 2, allocated: 0, trained: 1 }),
    ).toBe('직업 6 · 성장 +2 · 수련 +1');
    expect(levelJumpText(4, 5)).toBeNull();
    expect(levelJumpText(1, 1000)).toBe('레벨 1 → 1,000 (+999)');
  });
});
