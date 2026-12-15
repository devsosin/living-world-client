import type { WorldEvent } from './events';
import { objectParticle, skillEventText } from './skillFeedback';

const ev = (kind: 'skill_seen' | 'skill_learned', skill: string) =>
  ({
    seq: 1,
    kind,
    text: '서버 문장',
    payload: kind === 'skill_seen' ? { skill, source: 'enemy' } : { skill },
  }) as WorldEvent;
const skills = [
  { id: 'a', name: '그림자 발톱' },
  { id: 'b', name: '화염구' },
];

describe('skillEventText', () => {
  it('words a sighting and a learning with the catalog name', () => {
    expect(skillEventText(ev('skill_seen', 'a'), skills)).toBe('새 기술을 목격했다: 그림자 발톱');
    expect(skillEventText(ev('skill_learned', 'a'), skills)).toBe('깨달음 — 그림자 발톱을 익혔다');
    expect(skillEventText(ev('skill_learned', 'b'), skills)).toBe('깨달음 — 화염구를 익혔다');
  });

  it('is null without a name, so the server text is used', () => {
    expect(skillEventText(ev('skill_seen', 'x'), skills)).toBeNull();
    expect(skillEventText(ev('skill_seen', 'a'), undefined)).toBeNull();
  });

  it('picks the particle by the final consonant', () => {
    expect(objectParticle('발톱')).toBe('을');
    expect(objectParticle('화염구')).toBe('를');
    expect(objectParticle('ABC')).toBe('를');
  });
});
