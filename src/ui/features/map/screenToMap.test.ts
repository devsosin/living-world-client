import { applyToMap, nearestMarker } from './screenToMap';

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

describe('nearestMarker', () => {
  const markers = [
    { id: 'a', point: { x: 10, y: 10 } },
    { id: 'b', point: { x: 12, y: 10 } },
  ];
  const toScreen = (p: { x: number; y: number }) => ({ x: p.x * 4, y: p.y * 4 }); // 4 px per unit

  it('hits the marker whose screen distance is within the radius (a tap beside the glyph)', () => {
    expect(nearestMarker(markers, toScreen, { x: 40 - 12, y: 40 })?.id).toBe('a'); // 12 px away; the target is 44 px wide
  });

  it('prefers the nearest of two markers in range', () => {
    expect(nearestMarker(markers, toScreen, { x: 45, y: 40 })?.id).toBe('b'); // 3 px vs 5 px
  });

  it('is null on open ground beyond the radius', () => {
    expect(nearestMarker(markers, toScreen, { x: 40, y: 40 + 23 })).toBeNull();
  });

  it('measures in screen px, so zooming in shrinks the hit area in map units', () => {
    const zoomed = (p: { x: number; y: number }) => ({ x: p.x * 40, y: p.y * 40 });
    expect(nearestMarker(markers, zoomed, { x: 400 + 25, y: 400 })).toBeNull();
  });
});
