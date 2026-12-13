import type { MapPoint } from '@/domain/map';
import type { LocationId } from '@/domain/types';
import type { NodeMarker } from './mapView';

/** Label size in CSS px, whatever the zoom or screen. */
export const LABEL_PX = 12;
/** Node glyph and player ring radius in map units at zoom 1 (they are drawn at constant screen size). */
const GLYPH_UNITS = 3.6;
const RING_UNITS = 6.4;
const GAP_PX = 3;

export interface PlacedLabel {
  id: LocationId;
  /** Offset from the node, in screen px (the label is drawn at constant screen size). */
  dx: number;
  dy: number;
  anchor: 'start' | 'middle' | 'end';
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const around = (x: number, y: number, r: number): Box => ({
  x0: x - r,
  y0: y - r,
  x1: x + r,
  y1: y + r,
});

/** Rough text width in px: CJK glyphs are about one em wide, Latin about half. */
function textWidthPx(text: string): number {
  let w = 0;
  for (const ch of text) w += ch.charCodeAt(0) > 0x2e80 ? LABEL_PX : LABEL_PX * 0.55;
  return w;
}

/** Lower number = placed first = wins a collision. */
function priority(n: NodeMarker): number {
  if (n.current || n.selected) return 0;
  if (n.shape === 'stronghold') return 1;
  if (n.shape === 'contested') return 2;
  return 3;
}

/**
 * Greedy, collision-aware label placement in screen px. Labels are tried below, above, right,
 * then left of their node; one that would overlap a glyph, the player ring or an already placed
 * label is skipped. A node the player stands on is labelled outside the player ring. The current
 * and selected nodes are always labelled (best-effort position); the rest drop out until zoom
 * gives them room. Pure so it is unit-tested without a DOM.
 *
 * @param pxPerUnit screen px per map unit at zoom 1; `k` is the current zoom factor.
 */
export function placeLabels(
  nodes: NodeMarker[],
  player: MapPoint | null,
  pxPerUnit: number,
  k: number,
): PlacedLabel[] {
  const s = pxPerUnit * k; // screen px per map unit now
  const glyph = GLYPH_UNITS * pxPerUnit;
  const ring = RING_UNITS * pxPerUnit;
  const at = (p: MapPoint) => ({ x: p.x * s, y: p.y * s });
  const me = player ? at(player) : null;
  const taken: Box[] = nodes.map((n) => {
    const p = at(n.point);
    return around(p.x, p.y, glyph);
  });
  if (me) taken.push(around(me.x, me.y, ring));
  const h = LABEL_PX;
  const placed: PlacedLabel[] = [];
  for (const n of [...nodes].sort((a, b) => priority(a) - priority(b))) {
    const p = at(n.point);
    const underPlayer = me !== null && Math.hypot(p.x - me.x, p.y - me.y) < ring;
    const r = underPlayer ? ring : glyph;
    const w = textWidthPx(n.name);
    const c = [
      { a: 'middle', dx: 0, dy: r + h * 0.85, box: [-w / 2, r, w / 2, r + h] },
      { a: 'middle', dx: 0, dy: -r - h * 0.15, box: [-w / 2, -r - h, w / 2, -r] },
      {
        a: 'start',
        dx: r + GAP_PX,
        dy: h * 0.35,
        box: [r + GAP_PX, -h / 2, r + GAP_PX + w, h / 2],
      },
      {
        a: 'end',
        dx: -r - GAP_PX,
        dy: h * 0.35,
        box: [-r - GAP_PX - w, -h / 2, -r - GAP_PX, h / 2],
      },
    ].map(({ a, dx, dy, box }) => ({
      label: { id: n.id, dx, dy, anchor: a as PlacedLabel['anchor'] },
      box: { x0: p.x + box[0]!, y0: p.y + box[1]!, x1: p.x + box[2]!, y1: p.y + box[3]! },
    }));
    const pick =
      c.find((o) => !taken.some((t) => overlaps(o.box, t))) ??
      (priority(n) === 0 ? c[0] : undefined);
    if (!pick) continue;
    const m = GAP_PX / 2; // a little air between labels
    taken.push({
      x0: pick.box.x0 - m,
      y0: pick.box.y0 - m,
      x1: pick.box.x1 + m,
      y1: pick.box.y1 + m,
    });
    placed.push(pick.label);
  }
  return placed;
}
