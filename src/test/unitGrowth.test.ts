import type { Unit } from '@/domain/army';
import { growthView } from '@/domain/unitGrowth';
import { MOCK_UNIT_SKILLS } from '@/infrastructure/mocks/phase2/catalog';
import army from '@/infrastructure/mocks/phase2/fixtures/army_tamed_units.json';

const [wolf, boar, capped] = army.units as unknown as Unit[];

describe('growthView', () => {
  it('shows the XP ratio toward the next threshold and resolves unlocked skill names', () => {
    const g = growthView(wolf!, MOCK_UNIT_SKILLS)!;
    expect(g).toMatchObject({
      level: 3,
      levelCap: 4,
      xp: 210,
      xpToNext: 90,
      capped: false,
      bond: 28,
    });
    expect(g.xpRatio).toBeCloseTo(0.7);
    expect(g.skills.map((s) => s.name)).toEqual(['무리 사냥']);
  });

  it('never lists locked skills', () => {
    expect(growthView(boar!, MOCK_UNIT_SKILLS)!.skills).toEqual([]);
  });

  it('a unit without xp_to_next is at its cap with a full bar', () => {
    expect(growthView(capped!, MOCK_UNIT_SKILLS)).toMatchObject({
      capped: true,
      xpRatio: 1,
      bond: 100,
    });
  });

  it('is null without growth data', () => {
    expect(growthView({ ...wolf!, level: undefined })).toBeNull();
  });
});
