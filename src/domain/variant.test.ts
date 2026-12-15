import { percentText, variantSummary, variantView } from './variant';

describe('variantView', () => {
  it('is null without a variant (old responses)', () => {
    expect(variantView(undefined)).toBeNull();
  });

  it('rolls alone make an ordinary individual with only non-zero deviations, in stat order', () => {
    const v = variantView({
      stat_rolls: { max_hp: 5, attack: -3, defense: 0, accuracy: 1, evasion: -2 },
    })!;
    expect(v.notable).toBe(false);
    expect(v.deviations.map((d) => d.text)).toEqual(['+5%', '−3%', '+1%', '−2%']);
    expect(v.deviations.map((d) => d.label)).toEqual(['최대 HP', '공격', '명중', '회피']);
  });

  it('reads rarity, title and traits; an unknown rarity is dropped, not shown', () => {
    const v = variantView(
      {
        rarity: 'legendary',
        title: '날쌘 늑대',
        traits: [{ id: 'swift', name: '날쌘', description: '' }],
      },
      [{ id: 'swift', species: 'wolf', name: '날쌘', description: '이동 속도가 10% 빠르다.' }],
    )!;
    expect(v).toMatchObject({ rarityLabel: '전설', mark: '★', notable: true });
    expect(v.traits[0]!.description).toBe('이동 속도가 10% 빠르다.');
    expect(variantSummary(v)).toBe('★ 전설 날쌘 늑대');
    expect(variantView({ rarity: 'mythic' as never })!.notable).toBe(false);
  });

  it('formats percentages with a real minus sign', () => {
    expect([percentText(4), percentText(-4), percentText(0)]).toEqual(['+4%', '−4%', '0%']);
  });
});

describe('variantView on malformed input', () => {
  it('does not throw and reads as ordinary', () => {
    expect(variantView('x' as never)).toBeNull();
    expect(variantView({ traits: 'x' as never })!.notable).toBe(false);
  });
});
