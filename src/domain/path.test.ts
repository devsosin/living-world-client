import { pathFraction, sampleAt, type PathView } from './path';

const path: PathView = {
  mode: 'walk',
  points: [
    { x: 50, y: 50 },
    { x: 56, y: 50 },
    { x: 62.5, y: 41 },
  ],
  segments: [
    { distance_km: 6, seconds: 5400 },
    { distance_km: 11.1, seconds: 16000 },
  ],
  total_seconds: 21400,
  total_distance_km: 17.1,
};

describe('sampleAt', () => {
  it('starts at the first point and clamps before the start', () => {
    expect(sampleAt(path, 0)).toEqual({ x: 50, y: 50 });
    expect(sampleAt(path, -100)).toEqual({ x: 50, y: 50 });
  });

  it('interpolates inside a leg', () => {
    expect(sampleAt(path, 2700)).toEqual({ x: 53, y: 50 });
  });

  it('is exactly the corner at a leg boundary and continues on the next leg', () => {
    expect(sampleAt(path, 5400)).toEqual({ x: 56, y: 50 });
    const half = sampleAt(path, 5400 + 8000);
    expect(half.x).toBeCloseTo(59.25);
    expect(half.y).toBeCloseTo(45.5);
  });

  it('waits at the last point after the end', () => {
    expect(sampleAt(path, 21400)).toEqual({ x: 62.5, y: 41 });
    expect(sampleAt(path, 99999)).toEqual({ x: 62.5, y: 41 });
  });

  it('survives a zero-second leg', () => {
    const flat: PathView = {
      ...path,
      segments: [
        { distance_km: 0, seconds: 0 },
        { distance_km: 11.1, seconds: 100 },
      ],
    };
    expect(sampleAt(flat, 0)).toEqual({ x: 56, y: 50 });
  });
});

describe('pathFraction', () => {
  it('is clamped to 0..1', () => {
    expect(pathFraction(path, -5)).toBe(0);
    expect(pathFraction(path, 10700)).toBe(0.5);
    expect(pathFraction(path, 1e9)).toBe(1);
  });
});
