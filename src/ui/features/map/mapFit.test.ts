import { describe, expect, it } from 'vitest';
import { fitTransform } from './mapFit';

const VB = { x: -8, y: -8, size: 116 };

describe('fitTransform', () => {
  it('shows the whole map when there is nothing to fit', () => {
    expect(fitTransform([], VB, 1, 8)).toEqual({ k: 1, x: 0, y: 0 });
  });

  it('zooms in on a cluster and keeps it centred', () => {
    const pts = [
      { x: 24, y: 53 },
      { x: 40, y: 66 },
      { x: 30, y: 70 },
    ];
    const t = fitTransform(pts, VB, 1, 8);
    expect(t.k).toBeGreaterThan(3);
    // The bbox centre (32, 61.5) lands on the viewBox centre (50, 50).
    expect(t.k * 32 + t.x).toBeCloseTo(50);
    expect(t.k * 61.5 + t.y).toBeCloseTo(50);
  });

  it('caps the zoom for a single point and respects the minimum', () => {
    expect(fitTransform([{ x: 50, y: 50 }], VB, 1, 4).k).toBe(4);
    const wide = [
      { x: 0, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(fitTransform(wide, VB, 1, 8).k).toBe(1);
  });
});
