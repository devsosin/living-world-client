import { statPart } from './statFormulas';

describe('design/33 formulas', () => {
  it('matches the documented examples', () => {
    expect(statPart('max_hp', { vit: 2007 })).toBe(12062);
    expect(statPart('attack', { str: 2003 }, 'sword')).toBe(2005);
    expect(statPart('defense', { str: 2003, vit: 2007 })).toBe(1336);
    expect(statPart('move_speed', { agi: 999 })).toBe(124);
    expect(statPart('attack_speed', { agi: 24 })).toBe(107);
    expect(statPart('crit_chance', { agi: 24 })).toBe(9.2);
    expect(statPart('unknown', { agi: 1 })).toBeNull();
  });
});
