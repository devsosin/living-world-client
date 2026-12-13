import type { MapPoint } from '@/domain/map';
import type { LocationId } from '@/domain/types';
import type { NodeMarker } from './mapView';

/** On-screen label size in CSS px; map units are derived from the current zoom. */
export const LABEL_PX = 11;
const GLYPH_RADIUS = 3.6; // map units: node glyph (R 3.2, diamond 4.3 on its points) plus margin
const GAP_PX = 3;

export interface PlacedLabel {
  id: LocationId;
  x: number;
  y: number;
  anchor: 'start' | 'middle' | 'end';
  /** Font size in map units (constant on screen whatever the zoom). */
  fontSize: number;
}

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Rough text width in px: CJK glyphs are about one em wide, Latin about half. */
function textWidthPx(text: string): number {
  let w = 0;
  for (const ch of text) w += ch.charCodeAt(0) > 0x2e80 ? LABEL_PX : LABEL_PX * 0.55;
  return w;
}

/** Lower number = drawn first = wins a collision. */
function priority(n: NodeMarker): number {
  if (n.current || n.selected) return 0;
  if (n.shape === 'stronghold') return 1;
  if (n.shape === 'contested') return 2;
  return 3;
}

/**
 * Greedy, collision-aware label placement. Labels are tried below, above, right, then left of
 * their node; one that would overlap a glyph, the player marker or an already placed label is
 * skipped. The current and selected nodes are always labelled (best effort position); the rest
 * drop out until zoom gives them room. Pure so it is unit-tested without a DOM.
 *
 * @param pxPerUnit screen px per map unit at zoom 1; `k` is the current zoom factor.
 */
export function placeLabels(
  nodes: NodeMarker[],
  player: MapPoint | null,
  pxPerUnit: number,
  k: number,
): PlacedLabel[] {
  const u = 1 / (pxPerUnit * k); // map units per screen px
  const fontSize = LABEL_PX * u;
  const gap = GAP_PX * u;
  const taken: Box[] = nodes.map((n) => ({
    x0: n.point.x - GLYPH_RADIUS,
    y0: n.point.y - GLYPH_RADIUS,
    x1: n.point.x + GLYPH_RADIUS,
    y1: n.point.y + GLYPH_RADIUS,
  }));
  if (player) {
    taken.push({
      x0: player.x - GLYPH_RADIUS,
      y0: player.y - GLYPH_RADIUS,
      x1: player.x + GLYPH_RADIUS,
      y1: player.y + GLYPH_RADIUS,
    });
  }
  const order = [...nodes].sort((a, b) => priority(a) - priority(b));
  const placed: PlacedLabel[] = [];
  for (const n of order) {
    const text = n.name;
    const w = textWidthPx(text) * u;
    const h = fontSize;
    const r = GLYPH_RADIUS;
    const { x, y } = n.point;
    const candidates: { box: Box; label: PlacedLabel }[] = [
      {
        box: { x0: x - w / 2, y0: y + r, x1: x + w / 2, y1: y + r + h },
        a: 'middle',
        ty: y + r + h * 0.85,
        tx: x,
      },
      {
        box: { x0: x - w / 2, y0: y - r - h, x1: x + w / 2, y1: y - r },
        a: 'middle',
        ty: y - r - h * 0.15,
        tx: x,
      },
      {
        box: { x0: x + r + gap, y0: y - h / 2, x1: x + r + gap + w, y1: y + h / 2 },
        a: 'start',
        ty: y + h * 0.35,
        tx: x + r + gap,
      },
      {
        box: { x0: x - r - gap - w, y0: y - h / 2, x1: x - r - gap, y1: y + h / 2 },
        a: 'end',
        ty: y + h * 0.35,
        tx: x - r - gap,
      },
    ].map((c) => ({
      box: c.box,
      label: { id: n.id, x: c.tx, y: c.ty, anchor: c.a as PlacedLabel['anchor'], fontSize },
    }));
    const free = candidates.find((c) => !taken.some((t) => overlaps(c.box, t)));
    const pick = free ?? (priority(n) === 0 ? candidates[0] : undefined);
    if (!pick) continue;
    // Keep a little air between labels.
    taken.push({
      x0: pick.box.x0 - gap / 2,
      y0: pick.box.y0 - gap / 2,
      x1: pick.box.x1 + gap / 2,
      y1: pick.box.y1 + gap / 2,
    });
    placed.push(pick.label);
  }
  return placed;
}
