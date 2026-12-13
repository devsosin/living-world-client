import type { CSSProperties, ReactNode } from 'react';

/** Draws children at a constant screen size: the zoomed layer sets `--k` to the zoom factor. */
const FIXED_SIZE: CSSProperties = { transform: 'scale(calc(1 / var(--k, 1)))' };

export function Fixed({ children }: { children: ReactNode }) {
  return <g style={FIXED_SIZE}>{children}</g>;
}
