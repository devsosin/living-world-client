import { pickCell, sheetSize } from '@/domain/battle';
import type { SpriteDraw } from './spriteDraw';
import type { UnitMarker } from './fieldView';

/**
 * One animation cell of a unit sheet, anchored on the unit position (feet, centre). Allies face
 * right and enemies left: a sheet drawn the other way round is mirrored. A nested `<svg>` with a
 * `viewBox` over the cell clips the sheet image to one frame; nearest-neighbour sampling keeps pixels hard.
 */
export function UnitSprite({ unit, draw }: { unit: UnitMarker; draw: SpriteDraw }) {
  const { sheet, unitsPerArtPx: s } = draw;
  const cell = pickCell(sheet, unit.animation ?? { state: unit.state, sinceMs: 0 });
  if (!cell) return null;
  const [fw, fh] = sheet.frame;
  const [ax, ay] = sheet.anchor;
  const [sw, sh] = sheetSize(sheet);
  const faces = unit.side === 'hostile' ? 'left' : 'right';
  return (
    <g
      data-testid="unit-sprite"
      data-anim={cell.name}
      data-frame={cell.col}
      data-flipped={faces !== sheet.facing}
      transform={faces !== sheet.facing ? 'scale(-1 1)' : undefined}
      pointerEvents="none"
    >
      <svg
        x={-ax * s}
        y={-ay * s}
        width={fw * s}
        height={fh * s}
        viewBox={`${cell.col * fw} ${cell.row * fh} ${fw} ${fh}`}
        shapeRendering="crispEdges"
      >
        <image
          href={`/assets/${sheet.src}`}
          width={sw}
          height={sh}
          style={{ imageRendering: 'pixelated' }}
        />
      </svg>
    </g>
  );
}
