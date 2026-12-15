import { layoutLabels, textWidth, type LabelItem } from './labelLayout';

const item = (id: number, x: number, y: number, rank = 1): LabelItem => ({
  id,
  x,
  y,
  text: '오크 정찰병 1',
  rank,
});

describe('layoutLabels', () => {
  it('keeps the default spot (below) when nothing is near', () => {
    const out = layoutLabels([item(1, 10, 10), item(2, 30, 20)], { fontSize: 0.75 });
    expect(out.get(1)!.hidden).toBe(false);
    expect(out.get(1)!.dy).toBe(out.get(2)!.dy);
    expect(out.get(1)!.dy).toBeGreaterThan(0);
  });

  it('moves a label that would sit on a neighbour to another spot', () => {
    const out = layoutLabels([item(1, 10, 10, 0), item(2, 10.5, 11.2)], { fontSize: 0.75 });
    // The neighbour's body sits where the default (below) label would go, so it moves above.
    expect(out.get(1)!.dy).toBeLessThan(0);
    expect(out.get(2)!.hidden).toBe(false);
    expect(out.get(2)!.dy).not.toBe(out.get(1)!.dy);
  });

  it('hides the lower-priority labels of a pile and keeps the player', () => {
    const pile = [item(1, 10, 10, 0), ...[2, 3, 4, 5, 6, 7].map((i) => item(i, 10 + i * 0.1, 10))];
    const out = layoutLabels(pile, { fontSize: 1.5 });
    expect(out.get(1)!.hidden).toBe(false);
    expect([...out.values()].some((p) => p.hidden)).toBe(true);
  });

  it('never overlaps two visible labels', () => {
    const items = [1, 2, 3, 4].map((i) => item(i, 10 + i * 1.5, 10));
    const out = layoutLabels(items, { fontSize: 0.75 });
    const spots = items
      .filter((i) => !out.get(i.id)!.hidden)
      .map((i) => `${i.x}|${out.get(i.id)!.dy}`);
    expect(new Set(spots).size).toBe(spots.length);
  });
});

describe('layoutLabels inside the field', () => {
  const bounds = { width: 48, height: 32 };
  const box = (i: LabelItem, p: { dx: number; dy: number }, fs: number) => {
    const half = textWidth(i.text, fs) / 2;
    return { x0: i.x + p.dx - half, x1: i.x + p.dx + half, y0: i.y + p.dy - fs, y1: i.y + p.dy };
  };

  it('shifts a label at the right edge back inside the field', () => {
    const i = item(1, 47, 16);
    const p = layoutLabels([i], { fontSize: 1.5, bounds }).get(1)!;
    expect(p.hidden).toBe(false);
    expect(p.dx).toBeLessThan(0);
    expect(box(i, p, 1.5).x1).toBeLessThanOrEqual(48);
  });

  it('puts a label near the top edge below its unit, and hides one that fits nowhere', () => {
    const top = item(1, 20, 0.5);
    expect(layoutLabels([top], { fontSize: 1, bounds }).get(1)!.dy).toBeGreaterThan(0);
    const out = layoutLabels([item(2, 20, -3)], { fontSize: 1, bounds }).get(2)!;
    expect(out.hidden).toBe(true);
  });

  it('keeps labels clear of enlarged glyphs', () => {
    const a = layoutLabels([item(1, 10, 10)], { fontSize: 1 }).get(1)!;
    const b = layoutLabels([item(1, 10, 10)], { fontSize: 1, scale: 2 }).get(1)!;
    expect(b.dy).toBeGreaterThan(a.dy);
  });

  it('treats a tall sprite as an obstacle: a label above a neighbour does not overlap its sprite', () => {
    const lay = layoutLabels([item(1, 10, 10), item(2, 10, 6, 2)], {
      fontSize: 1,
      spriteTop: 2.5,
    });
    const upper = lay.get(2)!;
    // unit 1 stands 4 units below unit 2; its sprite top is 2.5 + bar above its feet at y=10
    expect(upper.hidden || upper.dy < 4).toBe(true);
    const own = layoutLabels([item(1, 10, 10)], { fontSize: 1, spriteTop: 2.5 }).get(1)!;
    expect(own.dy).toBeGreaterThan(0); // default spot stays below the feet
  });
});
