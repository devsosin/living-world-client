import { leadershipPhrase } from './leadership';

describe('leadership phrase', () => {
  it('maps the five tiers to coarse phrases', () => {
    expect(leadershipPhrase(0)).toBe('부대가 아직 당신의 지휘에 서툴다');
    expect(leadershipPhrase(4)).toBe('한 몸처럼 움직인다');
  });

  it('is hidden when the field is absent or out of range', () => {
    expect(leadershipPhrase(undefined)).toBeNull();
    expect(leadershipPhrase(5)).toBeNull();
    expect(leadershipPhrase(-1)).toBeNull();
    expect(leadershipPhrase(1.5)).toBeNull();
  });
});
