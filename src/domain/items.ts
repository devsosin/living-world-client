import type { SkillDef, UnitSkillDef } from './skills';
import type { Stats } from './stats';
import type { UnitTraitDef } from './variant';

/** PHASE 2 items (docs design/20). The server sends ids; names and numbers come from `catalog.items`. */
export type ItemKind = 'consumable' | 'equipment' | 'material' | 'quest';
export type EquipSlot = 'weapon' | 'armor' | 'accessory_1' | 'accessory_2';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'armor', 'accessory_1', 'accessory_2'];

/** 4 weapon families (D-038). A weapon is not a class. */
export type WeaponType = 'sword' | 'staff' | 'dagger' | 'bow';
export const WEAPON_TYPES: readonly WeaponType[] = ['sword', 'staff', 'dagger', 'bow'];

/** Unknown values are possible on the wire. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | string;

export interface ItemDef {
  id: string;
  name: string;
  kind: ItemKind;
  value: number;
  usable?: boolean;
  /** Equipment only; `accessory` fits both accessory slots. */
  slot?: EquipSlot | 'accessory';
  weapon_type?: WeaponType;
  rarity?: Rarity;
  required_level?: number;
  bonus?: Stats;
  /** Flavor text; absent until the server sends one. */
  description?: string;
  /** Quest items only (key pouch, D-208): the quest template whose end removes the item. */
  expires_with?: string;
}

export interface Equipment {
  weapon: string | null;
  armor: string | null;
  accessory_1: string | null;
  accessory_2: string | null;
}

/** Bag stack waiting at the place where it dropped because the bag was full. */
export interface PendingLootEntry {
  item: string;
  count: number;
  gained_seq: number;
}

/** `catalog.skills` only ever holds skills the player has discovered (D-035). */
export interface Catalog {
  items: ItemDef[];
  skills: SkillDef[];
  /** Tamed-monster signature skills (design/26); absent on old servers. */
  unit_skills?: UnitSkillDef[];
  /** Base text of the individual traits (D-045 B); absent on old servers. */
  unit_traits?: UnitTraitDef[];
}

export interface StartingWeaponOption {
  item: string;
  weapon_type: WeaponType;
}
