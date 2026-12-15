import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { packAtlas, runImport } from './import-assets.mjs';
import {
  binarizeAlpha,
  boxResize,
  downscale,
  inspect,
  magentaToAlpha,
  planResize,
  resizeNearest,
} from './process.mjs';
import { decodePng, encodePng } from './png.mjs';

const solid = (w, h, rgba) => ({
  width: w,
  height: h,
  data: Uint8Array.from({ length: w * h * 4 }, (_, i) => rgba[i % 4]),
});

describe('png codec', () => {
  it('round-trips RGBA', () => {
    const img = solid(3, 2, [10, 20, 30, 255]);
    const back = decodePng(encodePng(img));
    expect([back.width, back.height]).toEqual([3, 2]);
    expect(Array.from(back.data)).toEqual(Array.from(img.data));
  });
  it('rejects non-PNG', () => expect(() => decodePng(Buffer.from('nope'))).toThrow('not a PNG'));
});

describe('process', () => {
  it('passes files at target size', () => expect(planResize([16, 16], [16, 16]).kind).toBe('same'));
  it('scales anything bigger (no snapping)', () =>
    expect(planResize([1254, 1254], [32, 32])).toEqual({ kind: 'scale' }));
  it('errors when smaller than target', () =>
    expect(planResize([8, 8], [16, 16]).kind).toBe('error'));
  it('resizes with nearest (no blending)', () => {
    const img = solid(4, 4, [0, 0, 0, 255]);
    img.data.set([255, 0, 0, 255], (3 * 4 + 3) * 4); // block centre of output (1,1) samples (3,3)
    const out = resizeNearest(img, 2, 2);
    expect(Array.from(out.data.subarray(12, 16))).toEqual([255, 0, 0, 255]);
    expect(Array.from(out.data.subarray(0, 4))).toEqual([0, 0, 0, 255]);
  });
  it('turns a magenta background into alpha 0, keeps other pixels', () => {
    const img = solid(3, 3, [255, 0, 255, 255]);
    img.data.set([10, 200, 10, 255], 4 * 4);
    const { img: out } = magentaToAlpha(img);
    expect(out.data[3]).toBe(0);
    expect(Array.from(out.data.subarray(16, 20))).toEqual([10, 200, 10, 255]);
  });
  it('binarizes alpha and inspect finds leftovers', () => {
    const img = solid(2, 1, [5, 5, 5, 100]);
    img.data[7] = 200;
    expect(inspect(img, [2, 1]).problems).toHaveLength(1);
    const out = binarizeAlpha(img);
    expect([out.data[3], out.data[7]]).toEqual([0, 255]);
    expect(inspect(out, [2, 1]).problems).toEqual([]);
  });
});

/** A pixel-art drawing of n×n cells (deterministic noise over few colours) enlarged to size×size with a margin. */
function synthArt(n, size, margin) {
  const colors = [
    [200, 30, 30],
    [30, 160, 60],
    [40, 60, 220],
    [240, 220, 40],
  ];
  const cellsData = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const t = (i * 7 + Math.floor(i / n) * 3) % 6;
    cellsData.set(t >= 4 ? [0, 0, 0, 0] : [...colors[t], 255], i * 4);
  }
  const cell = (size - margin * 2) / n;
  const data = new Uint8Array(size * size * 4);
  for (let y = margin; y < size - margin; y++) {
    for (let x = margin; x < size - margin; x++) {
      const c =
        Math.min(n - 1, Math.floor((x - margin) / cell)) +
        Math.min(n - 1, Math.floor((y - margin) / cell)) * n;
      data.set(cellsData.subarray(c * 4, c * 4 + 4), (y * size + x) * 4);
    }
  }
  return {
    cells: { width: n, height: n, data: cellsData },
    big: { width: size, height: size, data },
  };
}

describe('downscale', () => {
  it('recovers a 32-cell grid from a 1254px non-integer-multiple original with a margin', () => {
    const { cells, big } = synthArt(32, 1254, 6);
    const r = downscale(big, [32, 32]);
    expect(r.method).toMatch(/^grid/);
    expect(Array.from(r.img.data)).toEqual(Array.from(cells.data));
  });
  it('falls back to a box average when no grid matches (smooth gradient)', () => {
    const img = solid(100, 100, [0, 0, 0, 255]);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) img.data.set([x * 2, y * 2, 100, 255], (y * 100 + x) * 4);
    const r = downscale(img, [10, 10]);
    expect(r.method).toBe('box');
    expect(Array.from(r.img.data.subarray(0, 4))).toEqual([9, 9, 100, 255]); // mean of 0..18 -> 9
  });
  it('box average blends coverage and keeps alpha weighting', () => {
    const img = solid(2, 1, [255, 0, 0, 255]);
    img.data.set([0, 0, 0, 0], 4); // right pixel transparent
    const out = boxResize(img, 1, 1);
    expect(Array.from(out.data)).toEqual([255, 0, 0, 128]); // colour not darkened by the transparent pixel
  });
});

describe('packAtlas', () => {
  it('lays frames out 16 per row without padding', () => {
    const frames = Array.from({ length: 18 }, (_, i) => ({
      name: `f${String(i).padStart(2, '0')}`,
      img: solid(4, 4, [i, 0, 0, 255]),
    }));
    const a = packAtlas(frames, [4, 4]);
    expect(a.size).toEqual([64, 8]);
    expect(a.coords.f00).toEqual([0, 0]);
    expect(a.coords.f15).toEqual([60, 0]);
    expect(a.coords.f16).toEqual([0, 4]);
    expect(a.img.data[(4 * 64 + 0) * 4]).toBe(16); // first pixel of frame 16
  });
});

describe('runImport', () => {
  let root;
  const log = [];
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'cl83-'));
    log.length = 0;
    mkdirSync(join(root, 'docs/design/prompts'), { recursive: true });
    for (const g of ['ui', 'skills'])
      mkdirSync(join(root, 'docs/design/assets/src', g), { recursive: true });
    const def = {
      anim: {},
      groups: {
        ui: { kind: 'icon', size: 8, entries: [{ id: 'icon_gold' }, { id: 'icon_food' }] },
        skills: {
          kind: 'icon',
          size: 8,
          hashed: true,
          saveFixed: { skill_generic: 'icons/skills/skill_generic.png' },
          entries: [{ id: 'fireball' }, { id: 'guard' }, { id: 'skill_generic' }],
        },
      },
    };
    writeFileSync(join(root, 'docs/design/prompts/assets.json'), JSON.stringify(def));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const opts = (extra = {}) => ({
    docsDir: join(root, 'docs'),
    outDir: join(root, 'out'),
    mapFile: join(root, 'map.json'),
    log: (l) => log.push(l),
    ...extra,
  });
  const put = (group, name, img) =>
    writeFileSync(join(root, 'docs/design/assets/src', group, name), encodePng(img));
  const outText = (rel) => readFileSync(join(root, 'out', rel));

  it('packs an icon group into one atlas, records frames in the manifest and is idempotent', () => {
    put('ui', 'icon_gold.png', synthArt(8, 250, 3).big);
    put('ui', 'icon_food.png', solid(8, 8, [1, 2, 3, 255]));
    const r1 = runImport(opts());
    expect(log.filter((l) => l.startsWith('error'))).toEqual([]);
    const ui = r1.manifest.icons.ui;
    expect(ui).toEqual({
      atlas: 'icons/ui.png',
      atlas_size: [128, 8],
      frame: [8, 8],
      frames: { icon_food: [0, 0], icon_gold: [8, 0] },
    });
    const atlas = decodePng(outText('icons/ui.png'));
    expect([atlas.width, atlas.height]).toEqual([128, 8]);
    expect(Array.from(atlas.data.subarray(0, 4))).toEqual([1, 2, 3, 255]); // file at target size passes through
    expect(existsSync(join(root, 'out/icons/ui/icon_gold.png'))).toBe(false);
    expect(log.some((l) => l.includes('(grid'))).toBe(true);
    const first = [outText('icons/ui.png'), outText('manifest.json')];
    const r2 = runImport(opts());
    expect(r2.counts.written).toBe(0);
    expect(
      outText('icons/ui.png').equals(first[0]) && outText('manifest.json').equals(first[1]),
    ).toBe(true);
  });
  it('names skill frames by hash, never by skill id, and reports new hashes', () => {
    put('skills', 'fireball.png', solid(8, 8, [9, 9, 9, 255]));
    put('skills', 'guard.png', solid(8, 8, [8, 8, 8, 255]));
    put('skills', 'skill_generic.png', solid(8, 8, [7, 7, 7, 255]));
    const table = join(root, 'table.json');
    writeFileSync(table, JSON.stringify({ fireball: 'a3f09c1d7e42' }));
    const r = runImport(opts({ skillIcons: table }));
    const frames = Object.keys(r.manifest.icons.skills.frames);
    expect(r.manifest.icons.skills.hashed).toBe(true);
    expect(frames).toContain('a3f09c1d7e42');
    expect(frames.at(-1)).toBe('skill_generic');
    expect(r.createdHashes.map(([id]) => id)).toEqual(['guard']);
    const manifest = outText('manifest.json').toString();
    expect(manifest.includes('fireball') || manifest.includes('guard')).toBe(false);
    // a hash chosen once stays the same
    const again = runImport(opts({ skillIcons: table }));
    expect(again.manifest.icons.skills.frames).toEqual(r.manifest.icons.skills.frames);
  });
  it('skips missing originals and errors on too-small originals and unknown ids', () => {
    put('ui', 'icon_gold.png', solid(4, 4, [1, 2, 3, 255]));
    put('ui', 'mystery.png', solid(8, 8, [1, 2, 3, 255]));
    const r = runImport(opts());
    expect(r.errors).toBe(2);
    expect(r.manifest.icons).toEqual({});
  });
});
