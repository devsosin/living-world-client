import { skillLabeler } from './skillLabel';

describe('skillLabeler (bubble names)', () => {
  const label = skillLabeler({
    skills: [{ id: 'power_hit', name: '강한 일격' }],
    unit_skills: [{ id: 'pack_hunt', name: '무리 사냥' }],
  });

  it('names a skill from the catalog, a monster skill from unit_skills', () => {
    expect(label('power_hit')).toBe('강한 일격');
    expect(label('pack_hunt')).toBe('무리 사냥');
  });

  it('the catalog name wins over the static label', () => {
    expect(skillLabeler({ skills: [{ id: 'guard', name: '방어' }] })('guard')).toBe('방어');
    expect(skillLabeler()('fireball')).toBe('화염구');
  });

  it('a skill the server has not named reads "처음 보는 기술", not 알 수 없는 스킬 or the id', () => {
    expect(label('shadow_claw')).toBe('처음 보는 기술');
    expect(skillLabeler()('pack_hunt')).toBe('처음 보는 기술');
  });
});
