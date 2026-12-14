import type { Character } from './character';
import type { Catalog, EquipSlot, ItemDef } from './items';
import { EQUIP_SLOTS } from './items';
import type { Stats } from './stats';

/** Bag slots when the server does not say (D-026). */
export const DEFAULT_BAG_CAPACITY = 24;
/** At this many free slots or fewer the bag shows a "nearly full" notice. */
export const NEARLY_FULL_FREE = 2;

export interface BagCell {
  item: string;
  count: number;
}

/** One entry per bag slot, `null` for empty ones (stack order is the server's). */
export function bagCells(character: Character): (BagCell | null)[] {
  const capacity = character.inventory.capacity ?? DEFAULT_BAG_CAPACITY;
  const cells: (BagCell | null)[] = character.inventory.stacks
    .slice(0, capacity)
    .map((s) => ({ item: s.item, count: s.count }));
  while (cells.length < capacity) cells.push(null);
  return cells;
}

export type BagFill = 'ok' | 'nearly_full' | 'full';

export function bagFill(character: Character): BagFill {
  const capacity = character.inventory.capacity ?? DEFAULT_BAG_CAPACITY;
  const free = capacity - character.inventory.stacks.length;
  if (free <= 0) return 'full';
  return free <= NEARLY_FULL_FREE ? 'nearly_full' : 'ok';
}

export const itemById = (catalog: Catalog | undefined, id: string | null | undefined) =>
  catalog?.items.find((i) => i.id === id);

/** Slots an equipment item may go to; accessories fit both accessory slots. Empty for non-equipment. */
export function slotsFor(def: ItemDef | undefined): EquipSlot[] {
  if (def?.kind !== 'equipment' || !def.slot) return [];
  return def.slot === 'accessory' || def.slot.startsWith('accessory_')
    ? ['accessory_1', 'accessory_2']
    : [def.slot];
}

/** Slot to equip into: the first empty fitting slot, else the first fitting one (it swaps). */
export function defaultSlot(def: ItemDef | undefined, character: Character): EquipSlot | null {
  const slots = slotsFor(def);
  return slots.find((s) => !character.equipment?.[s]) ?? slots[0] ?? null;
}

export interface StatDelta {
  stat: keyof Stats;
  delta: number;
}

const STAT_ORDER: (keyof Stats)[] = [
  'attack',
  'defense',
  'accuracy',
  'evasion',
  'max_hp',
  'max_mp',
];

/**
 * Change in stats if `candidate` replaced `current` (`null` = empty slot): the difference of the
 * two `bonus` blocks (design/20 "비교 표시"). Zero changes are left out. Display only; the
 * server decides what the equip really does.
 */
export function compareBonus(
  candidate: ItemDef | undefined,
  current: ItemDef | undefined | null,
): StatDelta[] {
  const out: StatDelta[] = [];
  for (const stat of STAT_ORDER) {
    const delta = (candidate?.bonus?.[stat] ?? 0) - (current?.bonus?.[stat] ?? 0);
    if (delta !== 0) out.push({ stat, delta });
  }
  return out;
}

/** Why the equip button is off, or null: the level requirement is public data. */
export function equipBlockReason(def: ItemDef | undefined, level: number): string | null {
  if (def && (def.required_level ?? 1) > level) return `Lv.${def.required_level} 필요`;
  return null;
}

/** Equipped item ids in slot order, for a stable render. */
export function equippedEntries(character: Character): { slot: EquipSlot; item: string | null }[] {
  return EQUIP_SLOTS.map((slot) => ({ slot, item: character.equipment?.[slot] ?? null }));
}
