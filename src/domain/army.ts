import type { Stats } from './stats';
import type { EntityId, SpeciesId } from './types';

/** One command slot per unit regardless of kind; PHASE 0 limit is 8 (DOC-2). Starts empty. */
export const ARMY_SLOT_LIMIT = 8;

export type UnitKind =
  { type: 'mercenary' } | { type: 'soldier' } | { type: 'captured_monster'; species: SpeciesId };

export type UnitStatus = 'ready' | 'injured';

export interface Unit {
  /** Unique id; captured monsters keep it for life. */
  id: EntityId;
  name: string;
  kind: UnitKind;
  stats: Stats;
  hp: number;
  status: UnitStatus;
}

export interface Army {
  units: Unit[];
}

/** Delegated-combat preset. */
export type Tactic = 'attack' | 'balanced' | 'retreat';
export const TACTICS: readonly Tactic[] = ['attack', 'balanced', 'retreat'];
