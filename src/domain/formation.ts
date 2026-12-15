import type { EntityId } from './types';

/**
 * Battle formation contract (docs/design/28-formation-grid.md, server SRV-126). The server owns the
 * grid and the placeable cells; the client never hard-codes 12×8 or the allowed zone.
 */
export interface FormationCell {
  /** 0 = ally side (left), counting toward the enemy. */
  col: number;
  /** 0 = top. */
  row: number;
}

/** One unit on one cell. The player character uses its own `character.id` as `unit_id`. */
export interface FormationPlacement extends FormationCell {
  unit_id: EntityId;
}

export interface FormationGrid {
  cols: number;
  rows: number;
  /** Battlefield units per cell side (4). */
  cell: number;
  /** Every cell the player may place a unit on. */
  allowed: FormationCell[];
}

/** Snapshot `formation`; absent on servers without the feature. Empty `cells` = automatic placement. */
export interface Formation {
  grid: FormationGrid;
  cells: FormationPlacement[];
}

/** `set_formation` request body field: a full replacement; empty `cells` clears the formation. */
export interface FormationRequest {
  cells: FormationPlacement[];
}

export const cellKey = (c: FormationCell): string => `${c.col},${c.row}`;

export function isAllowedCell(grid: FormationGrid, c: FormationCell): boolean {
  return grid.allowed.some((a) => a.col === c.col && a.row === c.row);
}

/** Highest column the player may use: the phone zoom covers columns 0..this. */
export function allowedMaxCol(grid: FormationGrid): number {
  return grid.allowed.reduce((m, c) => Math.max(m, c.col), 0);
}

/** Screen-reader coordinates: 1-based, "열 2 행 3". */
export function cellLabel(c: FormationCell): string {
  return `열 ${c.col + 1} 행 ${c.row + 1}`;
}
