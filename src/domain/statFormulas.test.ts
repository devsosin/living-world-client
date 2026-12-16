import { previewAllocation } from './statPreview';
import { statPart } from './statFormulas';
import type { AttributeEntry, StatEntry } from './stats';

const stat = (id: string, total: number): StatEntry => ({
  id,
  total,
  base: total,
  growth: 0,
  allocated: 0,
  trained: 0,
});
const attr = (id: string, value: number): AttributeEntry => ({ id, value, parts: [] });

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

describe('allocation preview', () => {
  const stats = [stat('str', 12), stat('vit', 10), stat('agi', 6), stat('int', 11)];
  const attrs = [attr('attack', 14), attr('defense', 7), attr('max_hp', 100), attr('evasion', 6)];

  it('str +10 raises attack by 10 and defense by 3 with a sword', () => {
    const effects = previewAllocation(stats, attrs, 'str', 10, 'sword');
    expect(effects.map((e) => [e.id, e.delta])).toEqual([
      ['attack', 10],
      ['defense', 3],
    ]);
  });

  it('a staff reads intelligence for attack, not strength', () => {
    const effects = previewAllocation(stats, attrs, 'str', 10, 'staff');
    expect(effects.map((e) => e.id)).toEqual(['defense']);
  });

  it('skips unknown attributes and zero amounts, and respects the 125 speed cap', () => {
    expect(previewAllocation(stats, [attr('mystery', 1)], 'str', 10)).toEqual([]);
    expect(previewAllocation(stats, attrs, 'str', 0)).toEqual([]);
    const capped = previewAllocation(stats, [attr('attack_speed', 124)], 'agi', 500);
    expect(capped[0]).toMatchObject({ after: 125, delta: 1 });
  });
});
