import type { CSSProperties, ReactNode } from 'react';

/** Constant screen size in map units at zoom 1 (glyphs); `--k` is set on the zoomed layer. */
const FIXED_SIZE: CSSProperties = { transform: 'scale(calc(1 / var(--k, 1)))' };
/** Constant screen size in CSS px (text); `--ppu` is the screen px per map unit at zoom 1. */
const FIXED_PX: CSSProperties = {
  transform: 'scale(calc(1 / (var(--k, 1) * var(--ppu, 1))))',
};

/** Draws children at a constant screen size whatever the zoom. `px`: units are CSS px. */
export function Fixed({ children, px = false }: { children: ReactNode; px?: boolean }) {
  return <g style={px ? FIXED_PX : FIXED_SIZE}>{children}</g>;
}
