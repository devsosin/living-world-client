import { eventFx, firesArrows, type UnitLookup } from './fx';
import type { FrameEvent } from './types';

const units: Record<number, ReturnType<UnitLookup>> = {
  1: { appearance: { job: 'ranger', weapon_type: 'bow' }, attack_range: 5 },
  2: { appearance: { job: 'warrior', weapon_type: 'sword' } },
  3: { appearance: { job: 'ranger', weapon_type: 'bow' } }, // bow but no range from the server: melee
  4: { appearance: { species: 'wolf' } },
};
const unitOf: UnitLookup = (id) => units[id];
const attacked = (attacker: number, hit = true) =>
  ({ type: 'attacked', attacker, target: 4, hit, damage: 3, target_hp: 10 }) as FrameEvent;
const skill = (unit: number, name: string, target?: number) =>
  ({ type: 'skill_used', unit, skill: name, ...(target ? { target } : {}) }) as FrameEvent;

describe('firesArrows', () => {
  it('needs a bow-family weapon and a range beyond melee', () => {
    expect(firesArrows(units[1])).toBe(true);
    expect(firesArrows(units[2])).toBe(false);
    expect(firesArrows(units[3])).toBe(false);
    expect(firesArrows(undefined)).toBe(false);
  });
});

describe('eventFx arrows (D-035: no skill id)', () => {
  it('flies an arrow for every ranged attack of a bow wielder, hit or miss, plus the spark on a hit', () => {
    expect(eventFx(attacked(1), unitOf).map((f) => f.id)).toEqual(['fx_arrow', 'fx_hit']);
    expect(eventFx(attacked(1, false), unitOf).map((f) => f.id)).toEqual(['fx_arrow']);
    expect(eventFx(attacked(2), unitOf).map((f) => f.id)).toEqual(['fx_hit']);
    expect(eventFx(attacked(3), unitOf).map((f) => f.id)).toEqual(['fx_hit']);
  });

  it('flies an arrow for any targeted skill of a bow wielder, whatever its id', () => {
    for (const name of ['anything_a', 'anything_b'])
      expect(eventFx(skill(1, name, 4), unitOf)).toEqual([{ target: 4, id: 'fx_arrow' }]);
    expect(eventFx(skill(1, 'anything_a'), unitOf)).toEqual([]); // no target
    expect(eventFx(skill(2, 'anything_a', 4), unitOf)).toEqual([]); // not a bow
    expect(eventFx(skill(1, 'fireball', 4), unitOf)).toEqual([{ target: 4, id: 'fx_fireball' }]);
  });
});
