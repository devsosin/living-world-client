import type { Character } from './character';
import type { ItemDef } from './items';
import {
  bagCells,
  bagFill,
  compareBonus,
  defaultSlot,
  equipBlockReason,
  slotsFor,
} from './bagView';

const zero = { max_hp: 0, max_mp: 0, attack: 0, defense: 0, accuracy: 0, evasion: 0 };
const sword = (bonus: Partial<typeof zero>, extra: Partial<ItemDef> = {}): ItemDef => ({
  id: 's',
  name: '검',
  kind: 'equipment',
  slot: 'weapon',
  value: 1,
  bonus: { ...zero, ...bonus },
  ...extra,
});
const char = (stacks: number, capacity?: number, equipment?: Character['equipment']) =>
  ({
    inventory: {
      capacity,
      stacks: Array.from({ length: stacks }, (_, i) => ({ item: `i${i}`, count: 1 })),
    },
    equipment,
  }) as unknown as Character;

describe('bag view', () => {
  it('draws every slot, empty ones as null (default 24)', () => {
    const cells = bagCells(char(2));
    expect(cells).toHaveLength(24);
    expect(cells[1]).toEqual({ item: 'i1', count: 1 });
    expect(cells[2]).toBeNull();
    expect(bagCells(char(1, 10))).toHaveLength(10);
  });

  it('warns when nearly full and full', () => {
    expect(bagFill(char(10))).toBe('ok');
    expect(bagFill(char(22))).toBe('nearly_full');
    expect(bagFill(char(24))).toBe('full');
  });

  it('compares bonuses as a difference and drops zero changes', () => {
    const better = sword({ attack: 5, evasion: 0 });
    const current = sword({ attack: 2, evasion: 1 });
    expect(compareBonus(better, current)).toEqual([
      { stat: 'attack', delta: 3 },
      { stat: 'evasion', delta: -1 },
    ]);
    expect(compareBonus(better, null)).toEqual([{ stat: 'attack', delta: 5 }]);
    expect(compareBonus(current, current)).toEqual([]);
  });

  it('accessories fit both accessory slots; the first empty one is the default', () => {
    const ring = sword({}, { slot: 'accessory_1' });
    expect(slotsFor(ring)).toEqual(['accessory_1', 'accessory_2']);
    expect(slotsFor({ ...ring, slot: 'accessory' })).toEqual(['accessory_1', 'accessory_2']);
    const c = char(0, 24, { weapon: null, armor: null, accessory_1: 'x', accessory_2: null });
    expect(defaultSlot(ring, c)).toBe('accessory_2');
    expect(slotsFor({ ...ring, kind: 'material' })).toEqual([]);
  });

  it('names the level requirement', () => {
    expect(equipBlockReason(sword({}, { required_level: 8 }), 4)).toBe('Lv.8 필요');
    expect(equipBlockReason(sword({}, { required_level: 3 }), 3)).toBeNull();
  });
});
