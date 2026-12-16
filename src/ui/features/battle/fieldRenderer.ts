/**
 * Which field renderer a battle gets. SVG nodes per unit look right and are easy to test, but
 * cost the main thread too much once a few dozen units move (200v200 drops under 15 fps on a phone
 * profile), so bigger fights are drawn on a canvas. Small fights keep the SVG field unchanged.
 */
export const CANVAS_MIN_UNITS = 64;

export type FieldRenderer = 'svg' | 'canvas';

let forced: FieldRenderer | null = null;

/** Force a renderer for every battle (the dev benchmark and visual comparisons); null = automatic. */
export function forceFieldRenderer(renderer: FieldRenderer | null): void {
  forced = renderer;
}

export function fieldRendererFor(unitCount: number): FieldRenderer {
  return forced ?? (unitCount >= CANVAS_MIN_UNITS ? 'canvas' : 'svg');
}
