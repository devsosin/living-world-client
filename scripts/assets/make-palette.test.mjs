import { describe, expect, it } from 'vitest';
import { gplText, histogram, pool, quantize } from './make-palette.mjs';
import { parseGpl } from './process.mjs';

const img = (px) => ({ data: Uint8Array.from(px.flatMap((c) => [...c, 255])) });

describe('make-palette', () => {
  it('shares per image sum to 1', () => {
    const h = histogram(
      img([
        [1, 2, 3],
        [1, 2, 3],
        [4, 5, 6],
      ]),
    );
    expect([...h.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  it('keeps a small distinct hue and is deterministic', () => {
    const big = img(Array.from({ length: 200 }, (_, i) => [100 + (i % 20), 100, 100]));
    const tiny = img([[250, 10, 10]]);
    const pts = pool([histogram(big), histogram(tiny)]);
    const a = quantize(pts, 4);
    expect(a.some((c) => c[0] > 200 && c[1] < 60)).toBe(true);
    expect(quantize(pts, 4)).toEqual(a);
  });
  it('writes a .gpl that parseGpl reads back', () => {
    const cols = [
      [0, 0, 0],
      [255, 128, 7],
    ];
    expect(parseGpl(gplText(cols, 'test'))).toEqual(cols);
  });
});
