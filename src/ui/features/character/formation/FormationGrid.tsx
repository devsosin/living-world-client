import type { KeyboardEvent } from 'react';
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
  /**
   * Phone: show only columns `0..zoomCols-1`, every cell at least 44 px, scrolling down inside the
   * box. Absent: the whole field (desktop).
   */
  zoomCols?: number;
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Arrow keys move focus to the nearest placeable cell in that direction. */
function moveFocus(e: KeyboardEvent<HTMLDivElement>) {
  const step = ARROWS[e.key];
  const here = (e.target as HTMLElement).dataset.cell;
  if (!step || !here) return;
  const [col, row] = here.split(',').map(Number) as [number, number];
  const cells = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-cell]')];
  for (let n = 1; n <= 12; n++) {
    const next = cells.find((c) => c.dataset.cell === `${col + step[0] * n},${row + step[1] * n}`);
    if (next) {
      e.preventDefault();
      next.focus();
      return;
    }
  }
}

/**
 * The battlefield as a grid of buttons. Cells come from the server's `grid` and `allowed`; a cell
 * the player may not use is hatched and hidden from assistive tech (colour is never the only cue).
 */
export function FormationGridView({ grid, cells, roster, selected, onCell, zoomCols }: Props) {
  const byId = new Map(roster.map((r) => [r.id, r]));
  const at = new Map(cells.map((c) => [cellKey(c), c.unit_id]));
  const cols = zoomCols ?? grid.cols;
  const all: FormationCell[] = [];
  for (let row = 0; row < grid.rows; row++)
    for (let col = 0; col < cols; col++) all.push({ col, row });
  const zoom = zoomCols !== undefined;
  const size = zoom ? 'h-11 min-w-11' : 'aspect-square';
  return (
    <div
      role="group"
      aria-label="진형 격자"
      onKeyDown={moveFocus}
      data-zoom={zoom || undefined}
      className="grid gap-px rounded border border-neutral-600 bg-neutral-700 p-px"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(${zoom ? '2.75rem' : '0'}, 1fr))` }}
    >
      {all.map((cell) => {
        const key = cellKey(cell);
        if (!isAllowedCell(grid, cell)) {
          return (
            <div
              key={key}
              aria-hidden="true"
              data-testid="formation-blocked-cell"
              className={`${size} bg-neutral-900 bg-[repeating-linear-gradient(135deg,transparent_0_3px,rgb(64_64_64)_3px_4px)]`}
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
            className={`flex ${size} items-center justify-center ${zoom ? 'text-sm' : 'text-[11px]'} leading-none focus-visible:z-10 ${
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
