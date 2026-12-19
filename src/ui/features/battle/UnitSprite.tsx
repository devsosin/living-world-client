import { pickCell, pickOverlayCell, sheetSize, type SpriteCell } from '@/domain/battle';
import type { SpriteSheet } from '@/domain/assets';
import type { SpriteDraw } from './spriteDraw';
import type { UnitMarker } from './fieldView';

/**
 * One animation cell of a unit sheet, anchored on the unit position (feet, centre), with the weapon
 * overlay (same grid) drawn right over the body. Allies face right and enemies left: a sheet drawn
 * the other way round is mirrored. A nested `<svg>` with a `viewBox` over the cell clips the sheet
 * image to one frame; nearest-neighbour sampling keeps pixels hard.
 */
export function UnitSprite({ unit, draw }: { unit: UnitMarker; draw: SpriteDraw }) {
  const { sheet, weapon, unitsPerArtPx: s } = draw;
  const anim = unit.animation ?? { state: unit.state, sinceMs: 0 };
  const cell = pickCell(sheet, anim);
  if (!cell) return null;
  const faces = unit.side === 'hostile' ? 'left' : 'right';
  const weaponCell = weapon ? pickOverlayCell(weapon, anim) : null;
  return (
    <>
      <SheetCell sheet={sheet} cell={cell} faces={faces} s={s} testId="unit-sprite" />
      {weapon && weaponCell && (
        <SheetCell sheet={weapon} cell={weaponCell} faces={faces} s={s} testId="weapon-sprite" />
      )}
    </>
  );
}

interface SheetCellProps {
  sheet: SpriteSheet;
  cell: SpriteCell;
  faces: 'left' | 'right';
  s: number;
  testId: string;
}

function SheetCell({ sheet, cell, faces, s, testId }: SheetCellProps) {
  const [fw, fh] = sheet.frame;
  const [ax, ay] = sheet.anchor;
  const [sw, sh] = sheetSize(sheet);
  return (
    <g
      data-testid={testId}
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
