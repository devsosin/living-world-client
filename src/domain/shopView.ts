import { compareBonus, itemById, slotsFor, type StatDelta } from './bagView';
import type { ItemDef } from './items';
import type { WorldSnapshot } from './snapshot';

/** Sell price of `count` units: one floor on the total, like the server (design/23). Display only. */
export function sellPrice(def: ItemDef | undefined, count: number, rate: number): number {
  return Math.floor(((def?.value ?? 0) * count * Math.round(rate * 100)) / 100);
}

/** "40%" — the server's current rate. */
export const ratePercent = (rate: number) => `${Math.round(rate * 100)}%`;

export interface BuyRow {
  item: string;
  def: ItemDef | undefined;
  price: number;
  /** Gold is enough for one. The server still decides. */
  affordable: boolean;
  /** Change versus what is worn in the slot it would go to; empty for non-equipment. */
  deltas: StatDelta[];
}

export function buyRows(s: WorldSnapshot): BuyRow[] {
  const { shop, character, catalog } = s;
  return (shop?.stock ?? []).map(({ item, price }) => {
    const def = itemById(catalog, item);
    const slot = slotsFor(def)[0];
    const worn = slot ? itemById(catalog, character.equipment?.[slot]) : undefined;
    return {
      item,
      def,
      price,
      affordable: character.gold >= price,
      deltas: slot ? compareBonus(def, worn) : [],
    };
  });
}

export interface SellRow {
  item: string;
  def: ItemDef | undefined;
  count: number;
  /** Price of one unit. */
  unit: number;
  total: number;
}

export function sellRows(s: WorldSnapshot): SellRow[] {
  const rate = s.shop?.sell_rate ?? 0.4;
  return s.character.inventory.stacks.map(({ item, count }) => {
    const def = itemById(s.catalog, item);
    return {
      item,
      def,
      count,
      unit: sellPrice(def, 1, rate),
      total: sellPrice(def, count, rate),
    };
  });
}

/** Material stacks in the bag and what `sell_bulk materials` would pay (preview only). */
export function bulkPreview(s: WorldSnapshot): { stacks: number; total: number } {
  const rows = sellRows(s).filter((r) => r.def?.kind === 'material');
  const rate = s.shop?.sell_rate ?? 0.4;
  const raw = rows.reduce((sum, r) => sum + (r.def?.value ?? 0) * r.count, 0);
  return { stacks: rows.length, total: Math.floor((raw * Math.round(rate * 100)) / 100) };
}
