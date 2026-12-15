import { describe, expect, it } from 'vitest';
import type { CodexEntry } from './codex';
import { codexDetails, codexSummary } from './codexView';

const sword: CodexEntry = {
  id: 'worn_sword',
  name: '낡은 검',
  discovered_rev: 1,
  table: 'item',
  def: {
    id: 'worn_sword',
    name: '낡은 검',
    kind: 'equipment',
    slot: 'weapon',
    weapon_type: 'sword',
    rarity: 'common',
    required_level: 1,
    bonus: { max_hp: 0, max_mp: 0, attack: 2, defense: 0, accuracy: 0, evasion: 0 },
    value: 20,
  },
};

describe('codex view', () => {
  it('summarises each table', () => {
    expect(
      codexSummary({ id: 'a', name: 'a', discovered_rev: 1, table: 'species', capturable: false }),
    ).toBe('포획 불가');
    expect(
      codexSummary({
        id: 'd',
        name: 'd',
        discovered_rev: 1,
        table: 'dungeon',
        recommended_level: 3,
      }),
    ).toBe('권장 레벨 3');
    expect(codexSummary(sword)).toContain('장비');
  });

  it('lists item details without zero bonuses', () => {
    const lines = codexDetails(sword);
    expect(lines.some((l) => l.includes('+2'))).toBe(true);
    expect(lines.join(' ')).not.toContain('+0');
    expect(lines).toContain('가치 20');
  });

  it('lists skill description, requirements and mastery effects', () => {
    const lines = codexDetails({
      id: 'power_strike',
      name: '강타',
      discovered_rev: 2,
      table: 'skill',
      def: {
        id: 'power_strike',
        name: '강타',
        kind: 'active',
        description: '힘껏 내려친다',
        requirements: { attack: 10 },
        mastery_effects: ['피해 증가'],
      },
    });
    expect(lines[0]).toBe('힘껏 내려친다');
    expect(lines.some((l) => l.startsWith('요건'))).toBe(true);
    expect(lines).toContain('· 피해 증가');
  });
});

describe('codex skill that is only seen (CLT-110)', () => {
  const seen: CodexEntry = {
    id: 'shadow_claw',
    name: '그림자 발톱',
    discovered_rev: 2,
    table: 'skill',
    def: {
      id: 'shadow_claw',
      name: '그림자 발톱',
      kind: 'active',
      learned: false,
      hint: '어둠 속에서 몸을 낮춰 보면 감이 올지도 모른다.',
    },
  };

  it('says it is not learned and shows only the vague hint', () => {
    expect(codexSummary(seen)).toContain('아직 익히지 못함');
    expect(codexDetails(seen)).toContain('단서: 어둠 속에서 몸을 낮춰 보면 감이 올지도 모른다.');
  });
});
