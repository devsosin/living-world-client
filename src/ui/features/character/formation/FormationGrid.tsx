import {
  cellKey,
  cellLabel,
  isAllowedCell,
  type FormationCell,
  type FormationGrid as Grid,
  type FormationPlacement,
} from '@/domain/formation';
import { unitMark, type RosterEntry } from '@/domain/formationView';
import type { EntityId } from '@/domain/types';

interface Props {
  grid: Grid;
  cells: FormationPlacement[];
  roster: RosterEntry[];
  selected: EntityId | null;
  /** Null: nothing can be pressed (the server does not offer `set_formation` now). */
  onCell: ((cell: FormationCell) => void) | null;
}

/**
 * The battlefield as a grid of buttons. Cells come from the server's `grid` and `allowed`; a cell
 * the player may not use is hatched and hidden from assistive tech (colour is never the only cue).
 */
export function FormationGridView({ grid, cells, roster, selected, onCell }: Props) {
  const byId = new Map(roster.map((r) => [r.id, r]));
  const at = new Map(cells.map((c) => [cellKey(c), c.unit_id]));
  const all: FormationCell[] = [];
  for (let row = 0; row < grid.rows; row++)
    for (let col = 0; col < grid.cols; col++) all.push({ col, row });
  return (
    <div
      role="group"
      aria-label="진형 격자"
      className="grid gap-px rounded border border-neutral-600 bg-neutral-700 p-px"
      style={{ gridTemplateColumns: `repeat(${grid.cols}, minmax(0, 1fr))` }}
    >
      {all.map((cell) => {
        const key = cellKey(cell);
        if (!isAllowedCell(grid, cell)) {
          return (
            <div
              key={key}
              aria-hidden="true"
              data-testid="formation-blocked-cell"
              className="aspect-square bg-neutral-900 bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(64_64_64)_3px_4px)]"
            />
          );
        }
        const unitId = at.get(key);
        const unit = unitId === undefined ? undefined : byId.get(unitId);
        const isSelected = unitId !== undefined && unitId === selected;
        const label = unit
          ? `${cellLabel(cell)}, ${unit.name} 놓임${isSelected ? ', 선택됨' : ''}`
          : `${cellLabel(cell)}, 비어 있음`;
        return (
          <button
            key={key}
            type="button"
            aria-label={label}
            disabled={!onCell}
            data-cell={key}
            onClick={() => onCell?.(cell)}
            className={`flex aspect-square items-center justify-center text-[11px] leading-none focus-visible:z-10 ${
              unit
                ? 'bg-sky-900 font-semibold text-sky-50'
                : 'bg-neutral-800 text-neutral-500 hover:bg-neutral-700'
            } ${isSelected ? 'outline-2 -outline-offset-2 outline-amber-300' : ''}`}
          >
            {unit ? `${isSelected ? '✓' : ''}${unitMark(unit)}` : '·'}
          </button>
        );
      })}
    </div>
  );
}
