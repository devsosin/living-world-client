import { layoutLabels, type LabelItem } from './labelLayout';

const item = (id: number, x: number, y: number, rank = 1): LabelItem => ({
  id,
  x,
  y,
  text: '오크 정찰병 1',
  rank,
});

describe('layoutLabels', () => {
  it('keeps the default spot (below) when nothing is near', () => {
    const out = layoutLabels([item(1, 10, 10), item(2, 30, 20)], 0.75);
    expect(out.get(1)!.hidden).toBe(false);
    expect(out.get(1)!.dy).toBe(out.get(2)!.dy);
    expect(out.get(1)!.dy).toBeGreaterThan(0);
  });

  it('moves a label that would sit on a neighbour to another spot', () => {
    const out = layoutLabels([item(1, 10, 10, 0), item(2, 10.5, 11.2)], 0.75);
    // The neighbour's body sits where the default (below) label would go, so it moves above.
    expect(out.get(1)!.dy).toBeLessThan(0);
    expect(out.get(2)!.hidden).toBe(false);
    expect(out.get(2)!.dy).not.toBe(out.get(1)!.dy);
  });

  it('hides the lower-priority labels of a pile and keeps the player', () => {
    const pile = [item(1, 10, 10, 0), ...[2, 3, 4, 5, 6, 7].map((i) => item(i, 10 + i * 0.1, 10))];
    const out = layoutLabels(pile, 1.5);
    expect(out.get(1)!.hidden).toBe(false);
    expect([...out.values()].some((p) => p.hidden)).toBe(true);
  });

  it('never overlaps two visible labels', () => {
    const items = [1, 2, 3, 4].map((i) => item(i, 10 + i * 1.5, 10));
    const out = layoutLabels(items, 0.75);
    const spots = items
      .filter((i) => !out.get(i.id)!.hidden)
      .map((i) => `${i.x}|${out.get(i.id)!.dy}`);
    expect(new Set(spots).size).toBe(spots.length);
  });
});
