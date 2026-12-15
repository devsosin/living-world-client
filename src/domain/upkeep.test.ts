import type { Army, Unit } from './army';
import { desertionRisks, moraleView, unitReadiness, upkeepView } from './upkeep';

const unit = (morale: number | undefined, status: Unit['status'] = 'ready'): Unit => ({
  id: 1,
  name: '방패병',
  kind: { type: 'mercenary' },
  stats: { max_hp: 10, max_mp: 0, attack: 1, defense: 1, accuracy: 1, evasion: 1 },
  hp: 10,
  status,
  morale,
});

describe('moraleView', () => {
  it.each([
    [100, 'steady'],
    [70, 'steady'],
    [69, 'shaken'],
    [40, 'shaken'],
    [39, 'low'],
    [20, 'low'],
    [19, 'critical'],
    [0, 'critical'],
  ])('%i is %s', (m, tier) => expect(moraleView(unit(m))?.tier).toBe(tier));

  it('is null without morale and clamps out-of-range values', () => {
    expect(moraleView(unit(undefined))).toBeNull();
    expect(moraleView(unit(140))?.value).toBe(100);
  });
});

describe('readiness and risk', () => {
  it('injured wins over sitting out; below 20 sits out; old responses are ready', () => {
    expect(unitReadiness(unit(10, 'injured'))).toBe('injured');
    expect(unitReadiness(unit(19))).toBe('sitting_out');
    expect(unitReadiness(unit(20))).toBe('ready');
    expect(unitReadiness(unit(undefined))).toBe('ready');
  });

  it('lists units below 20', () => {
    const army: Army = { units: [unit(50), unit(5), unit(undefined)] };
    expect(desertionRisks(army)).toHaveLength(1);
  });
});

describe('upkeepView', () => {
  it('takes the shortfall from the server', () => {
    const v = upkeepView({
      wage_total: 8,
      food_needed: 1,
      gold: 5,
      food: 0,
      shortfall: { wage: 3, food: 1 },
    });
    expect(v.short).toBe(true);
    expect(v.lines.map((l) => [l.key, l.missing])).toEqual([
      ['wage', 3],
      ['food', 1],
    ]);
  });

  it('is not short without a shortfall', () => {
    expect(upkeepView({ wage_total: 2, food_needed: 1, gold: 9, food: 4 }).short).toBe(false);
  });
});
