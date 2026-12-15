import { cellKey, type FormationGrid, type FormationPlacement } from '@/domain/formation';

/**
 * Whole field, not operable: where the placed units are on the 12×8 field and which part the zoomed
 * grid below shows. Decoration only (the zoomed grid and chips carry the same facts as text).
 */
export function FieldThumbnail({
  grid,
  cells,
  zoomCols,
}: {
  grid: FormationGrid;
  cells: FormationPlacement[];
  zoomCols: number;
}) {
  const allowed = new Set(grid.allowed.map(cellKey));
  return (
    <svg
      role="presentation"
      aria-hidden="true"
      data-testid="formation-thumbnail"
      viewBox={`0 0 ${grid.cols} ${grid.rows}`}
      className="pointer-events-none w-full rounded border border-neutral-600 bg-neutral-900"
      style={{ aspectRatio: `${grid.cols} / ${grid.rows}` }}
    >
      {grid.allowed.map((c) => (
        <rect key={cellKey(c)} x={c.col} y={c.row} width={1} height={1} fill="#404040" />
      ))}
      {Array.from({ length: grid.cols * grid.rows }, (_, i) => ({
        col: i % grid.cols,
        row: Math.floor(i / grid.cols),
      }))
        .filter((c) => !allowed.has(cellKey(c)))
        .map((c) => (
          <rect
            key={cellKey(c)}
            x={c.col}
            y={c.row}
            width={1}
            height={1}
            fill="none"
            stroke="#262626"
            strokeWidth={0.05}
          />
        ))}
      {cells.map((c) => (
        <circle key={c.unit_id} cx={c.col + 0.5} cy={c.row + 0.5} r={0.38} fill="#38bdf8" />
      ))}
      <rect
        x={0}
        y={0}
        width={zoomCols}
        height={grid.rows}
        fill="none"
        stroke="#fcd34d"
        strokeWidth={0.12}
        strokeDasharray="0.4 0.25"
      />
    </svg>
  );
}
