import type {
  Formation,
  FormationCell,
  FormationGrid,
  FormationPlacement,
} from '@/domain/formation';
import { cellKey } from '@/domain/formation';
import type { MockResponse } from './idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Server grid as the contract describes it (design/28, D-050 12×8; D-052 A: columns 1–4 × rows 1–6 placeable). */
export const MOCK_FORMATION_GRID: FormationGrid = {
  cols: 12,
  rows: 8,
  cell: 4,
  allowed: Array.from({ length: 4 * 6 }, (_, i) => ({
    col: 1 + Math.floor(i / 6),
    row: 1 + (i % 6),
  })),
};

/** Snapshot `formation`. Like the server (SRV #253), entries of units no longer in the army are hidden. */
export function formationView(state: WorldState): Formation {
  const inArmy = new Set<number>([state.character.id, ...state.units.map((u) => u.id)]);
  return {
    grid: MOCK_FORMATION_GRID,
    cells: structuredClone(state.formation.filter((c) => inArmy.has(c.unit_id))),
  };
}

const isCellInput = (c: unknown): c is FormationPlacement =>
  typeof c === 'object' &&
  c !== null &&
  Number.isInteger((c as FormationPlacement).unit_id) &&
  Number.isInteger((c as FormationPlacement).col) &&
  Number.isInteger((c as FormationPlacement).row);

/**
 * set_formation: full replacement, all or nothing. Unknown or out-of-army unit, a cell outside
 * `allowed`, two units on one cell or one unit twice answer INVALID_ACTION. Empty `cells` clears.
 */
export function setFormation(
  { state }: Ctx,
  formation: { cells?: unknown } | undefined,
): MockResponse {
  const cells = formation?.cells;
  if (!Array.isArray(cells) || !cells.every(isCellInput)) {
    return reject(state, 'INVALID_ACTION', '진형 본문이 올바르지 않습니다.');
  }
  if (state.encounter)
    return reject(state, 'INVALID_ACTION', '전투 중에는 진형을 바꿀 수 없습니다.');
  const inArmy = new Set<number>([state.character.id, ...state.units.map((u) => u.id)]);
  const allowed = new Set(MOCK_FORMATION_GRID.allowed.map((c: FormationCell) => cellKey(c)));
  const seenUnits = new Set<number>();
  const seenCells = new Set<string>();
  for (const c of cells) {
    if (!inArmy.has(c.unit_id)) {
      return reject(state, 'INVALID_ACTION', '편성에 없는 유닛은 놓을 수 없습니다.');
    }
    if (!allowed.has(cellKey(c))) {
      return reject(state, 'INVALID_ACTION', '그 칸에는 놓을 수 없습니다.');
    }
    if (seenUnits.has(c.unit_id) || seenCells.has(cellKey(c))) {
      return reject(state, 'INVALID_ACTION', '한 칸에는 한 유닛만 놓을 수 있습니다.');
    }
    seenUnits.add(c.unit_id);
    seenCells.add(cellKey(c));
  }
  state.formation = cells.map(({ unit_id, col, row }) => ({ unit_id, col, row }));
  confirm(
    state,
    { kind: 'state_changed', payload: { cause: { type: 'formation_set', cells: cells.length } } },
    cells.length === 0 ? '진형을 해제했다.' : '진형을 정했다.',
  );
  return accept(state, null, 0);
}
