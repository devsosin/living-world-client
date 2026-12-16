import { itemName, jobLabel, skillName, speciesName } from './labels';

describe('labels', () => {
  it('names known ids', () => {
    expect(skillName('fireball')).toBe('화염구');
    expect(skillName('guard')).toBe('방패 방어');
    expect(skillName('tame')).toBe('포획');
    expect(speciesName('forest_boar')).toBe('숲멧돼지');
    expect(itemName('wolf_pelt')).toBe('늑대 가죽');
  });

  it('never returns the raw id for an unknown or missing one', () => {
    expect(skillName('meteor_swarm')).toBe('알 수 없는 스킬');
    expect(speciesName('dire_boar')).toBe('알 수 없는 몬스터');
    expect(itemName('moon_stone')).toBe('알 수 없는 아이템');
    expect(skillName(undefined)).toBe('알 수 없는 스킬');
    expect(speciesName('constructor')).toBe('알 수 없는 몬스터');
  });
});

describe('job labels (server catalog classes)', () => {
  it('names every class the server catalog has, including the event job', () => {
    const names = ['warrior', 'mage', 'scout', 'ranger', 'merchant', 'sentinel'].map(jobLabel);
    expect(names).toEqual(['전사', '마법사', '정찰자', '사수', '상인', '파수꾼']);
    expect(jobLabel('nope')).toBe('알 수 없는 직업');
  });
});
