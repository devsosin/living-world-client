import {
  changeLines,
  attributeText,
  pointsJumpText,
  partLabel,
  partValueText,
  knownAttributes,
  statComposition,
} from './statView';

describe('stat view rules', () => {
  it('writes values with grouping and percent units', () => {
    expect(attributeText('max_hp', 12062)).toBe('12,062');
    expect(attributeText('attack_speed', 125)).toBe('125%');
    expect(attributeText('crit_chance', 1970)).toBe('19.7%');
    expect(attributeText('crit_chance', 4500)).toBe('45%');
    expect(attributeText('crit_chance', 0)).toBe('0%');
    expect(partValueText('crit_chance', 130)).toBe('+1.3%');
    expect(partValueText('attack', -2)).toBe('-2');
    expect(partValueText('attack_speed', 6)).toBe('+6%');
  });

  it('ignores attribute ids it does not know', () => {
    const list = [{ id: 'crit_chance' }, { id: 'luck' }, { id: 'max_hp' }];
    expect(knownAttributes(list).map((a) => a.id)).toEqual(['crit_chance', 'max_hp']);
  });

  it('labels the sources without ever showing a raw id', () => {
    expect(partLabel({ source: 'stat', ref: 'base', value: 100 }, undefined)).toBe('기본');
    expect(partLabel({ source: 'stat', ref: 'str', value: 1 }, undefined)).toBe('힘 기본식');
    expect(partLabel({ source: 'mastery', ref: 'weapon_sword', value: 1 }, undefined)).toBe(
      '검 숙련',
    );
    expect(partLabel({ source: 'passive', ref: 'zzz', value: 1 }, undefined)).toBe('단련 활동');
    expect(partLabel({ source: 'gear', ref: 'zzz', value: 1 }, undefined)).toBe(
      '장비 알 수 없는 아이템',
    );
  });

  it('describes a stat and a points jump', () => {
    expect(
      statComposition({ id: 'str', total: 9, base: 6, growth: 2, allocated: 0, trained: 1 }),
    ).toBe('직업 6 · 성장 +2 · 수련 +1');
    expect(pointsJumpText(1)).toBeNull();
    expect(pointsJumpText(30)).toBe('한 번에 +30');
  });
});

describe('changeLines', () => {
  it('writes only the lines that moved, with crit in 1/100 %p and speeds in %', () => {
    const lines = changeLines([
      { id: 'attack', before: 10, after: 10 },
      { id: 'crit_chance', before: 1970, after: 2010 },
      { id: 'move_speed', before: 112, after: 113 },
      { id: 'attack_speed', before: 108, after: 108 },
      { id: 'unknown_thing', before: 1, after: 2 },
    ]).map((l) => l.text);
    expect(lines).toEqual(['치명타 확률 19.7% → 20.1% (+0.4%)', '이동 속도 112% → 113% (+1%)']);
  });
});
