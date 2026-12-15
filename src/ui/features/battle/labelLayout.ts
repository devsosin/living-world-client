/** One label to place: the unit's spot, its text and how much it matters when space runs out. */
export interface LabelItem {
  id: number;
  x: number;
  y: number;
  text: string;
  /** Lower is placed first and keeps its spot (player, then allies, then enemies). */
  rank: number;
}

export interface PlacedLabel {
  /** Baseline offset from the unit centre, in map units. */
  dy: number;
  /** Sideways shift that keeps the label inside the field. */
  dx: number;
  /** No free spot: the label is hidden until the unit is hovered. */
  hidden: boolean;
}

interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** Body radius and the HP bar above it, matching `UnitGlyph`. */
export const BODY_R = 0.65 * 1.7;
const BAR_TOP = BODY_R + 0.85;
/** Half the HP bar width; the body and its bar are one obstacle for other labels. */
const BAR_HALF = 1.1;

/** Rough text width: full-width (Hangul) glyphs are about 1em, Latin and digits about half. */
export function textWidth(text: string, fontSize: number): number {
  let w = 0;
  for (const ch of text) w += (ch.codePointAt(0) ?? 0) > 0x2e80 ? 1 : 0.55;
  return w * fontSize;
}

const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

export interface LayoutOptions {
  /** Label size in map units. */
  fontSize: number;
  /** Unit glyphs are drawn this many times larger (small screens); labels keep clear of them. */
  scale?: number;
  /** The field box; labels stay inside it (shifted sideways, or hidden when they cannot fit). */
  bounds?: { width: number; height: number };
  /** Sprite height above the unit position in map units (0 = glyph only); body and HP bar sit above it. */
  spriteTop?: number;
}

/**
 * Greedy label placement: each label tries below its unit, above the HP bar, then one more line
 * below and above, and takes the first spot that touches no placed label and no unit body and lies
 * inside the field. Sideways it is shifted to stay inside. If no spot is free it is hidden (shown
 * on hover), so labels never pile up or leave the field.
 */
export function layoutLabels(
  items: readonly LabelItem[],
  { fontSize, scale = 1, bounds, spriteTop = 0 }: LayoutOptions,
): Map<number, PlacedLabel> {
  const bodyR = BODY_R * scale;
  const barTop = spriteTop > 0 ? spriteTop + 0.85 * scale : BAR_TOP * scale;
  const half0 = spriteTop > 0 ? Math.max(BAR_HALF * scale, spriteTop * 0.6) : BAR_HALF * scale;
  const bodies: Box[] = items.map((i) => ({
    x0: i.x - half0,
    x1: i.x + half0,
    y0: i.y - barTop,
    y1: i.y + bodyR,
  }));
  const line = fontSize * 1.1;
  const offsets = [
    bodyR + line,
    -barTop - fontSize * 0.2,
    bodyR + line * 2,
    -barTop - fontSize * 0.2 - line,
  ];
  const placed: Box[] = [];
  const out = new Map<number, PlacedLabel>();
  for (const item of [...items].sort((a, b) => a.rank - b.rank || a.id - b.id)) {
    const half = textWidth(item.text, fontSize) / 2;
    let dx = 0;
    if (bounds) {
      dx = Math.max(half - item.x, Math.min(bounds.width - half - item.x, 0));
    }
    let chosen: { dy: number; box: Box } | null = null;
    for (const dy of offsets) {
      const box = {
        x0: item.x + dx - half,
        x1: item.x + dx + half,
        y0: item.y + dy - fontSize,
        y1: item.y + dy + fontSize * 0.2,
      };
      const inside = !bounds || (box.y0 >= 0 && box.y1 <= bounds.height);
      if (inside && ![...placed, ...bodies].some((b) => overlaps(box, b))) {
        chosen = { dy, box };
        break;
      }
    }
    if (chosen) placed.push(chosen.box);
    out.set(item.id, { dy: chosen?.dy ?? offsets[0]!, dx, hidden: !chosen });
  }
  return out;
}
