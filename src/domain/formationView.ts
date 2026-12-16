import type { Unit } from './army';
import type { Character } from './character';
import {
  cellKey,
  isAllowedCell,
  type Formation,
  type FormationCell,
  type FormationGrid,
  type FormationPlacement,
} from './formation';
import { unitReadiness } from './upkeep';
import type { EntityId } from './types';

/** A unit the editor lists: the player first, then the army in order. */
export interface RosterEntry {
  id: EntityId;
  name: string;
  isPlayer: boolean;
  /** Why it cannot be placed (`battle_ready` is false); absent when it can. */
  blocked?: 'injured' | 'sitting_out' | 'not_ready';
}

/** Player + army units. Units without the server's `battle_ready` are blocked; injured / low morale only name the reason. */
export function formationRoster(
  character: Pick<Character, 'id' | 'name'>,
  units: Unit[],
): RosterEntry[] {
  return [
    { id: character.id, name: character.name, isPlayer: true },
    ...units.map((u): RosterEntry => {
      const r = u.battle_ready
        ? 'ready'
        : unitReadiness(u) === 'ready'
          ? 'not_ready'
          : unitReadiness(u);
      return {
        id: u.id,
        name: u.name,
        isPlayer: false,
        ...(r === 'ready' ? {} : { blocked: r }),
      };
    }),
  ];
}

export const BLOCKED_LABEL = {
  injured: '부상 · 불참',
  sitting_out: '사기 낮음 · 불참',
  not_ready: '준비 안 됨 · 불참',
} as const;

/**
 * Cells to edit: the server's (it already hides units outside the army), minus units that cannot
 * fight now (their saved cells come back once they recover).
 */
export function placementsOf(
  formation: Formation | undefined,
  roster: RosterEntry[],
): FormationPlacement[] {
  if (!formation) return [];
  const placeable = new Set(roster.filter((r) => !r.blocked).map((r) => r.id));
  return formation.cells.filter((c) => placeable.has(c.unit_id));
}

export function cellOf(cells: FormationPlacement[], unitId: EntityId): FormationCell | undefined {
  const p = cells.find((c) => c.unit_id === unitId);
  return p ? { col: p.col, row: p.row } : undefined;
}

export function unitAt(cells: FormationPlacement[], at: FormationCell): EntityId | undefined {
  return cells.find((c) => c.col === at.col && c.row === at.row)?.unit_id;
}

/**
 * Put `unitId` on `at`. A free allowed cell takes it (moving it from its old cell); an occupied one
 * swaps (the other unit takes this unit's old cell, or becomes unplaced when this one had none).
 * Cells outside the server's `allowed` are ignored: the draft never holds an invalid cell.
 */
export function placeUnit(
  cells: FormationPlacement[],
  grid: FormationGrid,
  unitId: EntityId,
  at: FormationCell,
): FormationPlacement[] {
  if (!isAllowedCell(grid, at)) return cells;
  const from = cellOf(cells, unitId);
  const other = unitAt(cells, at);
  if (other === unitId) return cells;
  const rest = cells.filter((c) => c.unit_id !== unitId && c.unit_id !== other);
  const next: FormationPlacement[] = [...rest, { unit_id: unitId, ...at }];
  if (other !== undefined && from) next.push({ unit_id: other, ...from });
  return next;
}

export function removeUnit(cells: FormationPlacement[], unitId: EntityId): FormationPlacement[] {
  return cells.filter((c) => c.unit_id !== unitId);
}

/** Same placements regardless of order. */
export function sameCells(a: FormationPlacement[], b: FormationPlacement[]): boolean {
  if (a.length !== b.length) return false;
  const key = (c: FormationPlacement) => `${c.unit_id}@${cellKey(c)}`;
  const set = new Set(a.map(key));
  return b.every((c) => set.has(key(c)));
}

/** Two characters that name a unit on its cell. */
export const unitMark = (r: RosterEntry): string =>
  r.isPlayer ? '나' : [...r.name].slice(0, 2).join('');
