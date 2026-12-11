export type UnitKind = 'mercenary' | 'levy' | 'captured_monster';

export interface SquadUnit {
  /** Unique id; captured monsters keep it for life. */
  id: string;
  kind: UnitKind;
  species_id: string;
  name: string;
}

/** One command slot per unit regardless of kind (DOC-2). Starts empty. */
export interface Squad {
  slot_capacity: number;
  units: SquadUnit[];
}
