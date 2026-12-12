import { applyToMap } from './screenToMap';

describe('applyToMap', () => {
  it('undoes the zoom/pan matrix (2x zoom, shifted)', () => {
    // screen = map * 2 + (10, 20)  =>  map = (screen - offset) / 2
    const inverse = { a: 0.5, b: 0, c: 0, d: 0.5, e: -5, f: -10 };
    expect(applyToMap(inverse, 135, 120)).toEqual({ x: 62.5, y: 50 });
  });

  it('is null outside the map (the margin around it)', () => {
    const inverse = { a: 1, b: 0, c: 0, d: 1, e: -8, f: -8 };
    expect(applyToMap(inverse, 3, 50)).toBeNull();
    expect(applyToMap(inverse, 108.5, 50)).toBeNull();
  });
});
