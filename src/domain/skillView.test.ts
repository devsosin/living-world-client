import type { Character } from './character';
import type { Catalog } from './items';
import { masteryHint, skillCards, splitSkillCards, unmetRequirements } from './skillView';
import { masterySteps } from './skills';

const stats = { max_hp: 100, max_mp: 20, attack: 12, defense: 4, accuracy: 6, evasion: 3 };
const character = (extra: Partial<Character> = {}) =>
  ({ stats, skills: ['guard', 'ghost'], ...extra }) as unknown as Character;
const catalog: Catalog = {
  items: [],
  skills: [
    { id: 'guard', name: '방어', kind: 'active', requirements: { defense: 5 } },
    { id: 'scouting', name: '정찰', kind: 'exploration' },
  ],
};

describe('skill view', () => {
  it('quantises the bar: missing fill is the top step, others 0..3', () => {
    expect(masterySteps(undefined)).toBe(4);
    expect([0, 0.25, 0.5, 0.75].map(masterySteps)).toEqual([0, 1, 2, 3]);
  });

  it('draws only skills the catalog defines, never ids from character.skills alone', () => {
    const cards = skillCards(
      character({ skill_progress: [{ skill: 'guard', mastery: 2, fill: 0.5 }] }),
      catalog,
    );
    expect(cards.map((c) => c.def.id)).toEqual(['guard', 'scouting']);
    expect(cards[0]).toMatchObject({ mastery: 2, steps: 2 });
    expect(cards[1]).toMatchObject({ mastery: 1, steps: 4 });
    expect(skillCards(character(), undefined)).toEqual([]);
    expect(skillCards(character(), { items: [], skills: [] })).toEqual([]);
  });

  it('flags unmet stat requirements using effective stats when sent', () => {
    expect(unmetRequirements(catalog.skills[0]!, stats)).toEqual([{ stat: 'defense', needed: 5 }]);
    const cards = skillCards(character({ effective_stats: { ...stats, defense: 7 } }), catalog);
    expect(cards[0]!.unmet).toEqual([]);
  });

  it('describes mastery without numbers', () => {
    for (const s of [0, 1, 2, 3, 4]) expect(masteryHint(s)).not.toMatch(/\d/);
  });
});

describe('learned vs discovered-only skills', () => {
  const cards = skillCards(character(), {
    items: [],
    skills: [
      { id: 'guard', name: '방어', kind: 'active' },
      { id: 'bite', name: '물어뜯기', kind: 'active', learned: false },
      { id: 'scouting', name: '정찰', kind: 'exploration', learned: true },
    ],
  });

  it('treats a missing flag as learned and splits on an explicit false', () => {
    const { learned, seen } = splitSkillCards(cards);
    expect(learned.map((c) => c.def.id)).toEqual(['guard', 'scouting']);
    expect(seen.map((c) => c.def.id)).toEqual(['bite']);
  });
});
