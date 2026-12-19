import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { crc32, deflateSync } from 'node:zlib';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { packAtlas, runImport, skillIconHash } from './import-assets.mjs';
import {
  binarizeAlpha,
  boxResize,
  downscale,
  fitIcon,
  fitPainted,
  opaqueBounds,
  inspect,
  magentaToAlpha,
  modeDownscale,
  planResize,
  removeFlatBackground,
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

/** Hand-built PNG of any colour type / bit depth; rows are packed bytes (filter 0 is prepended). */
function rawPng({ width, height, depth, colorType, rows, palette, trns }) {
  const chunk = (type, data) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(data.length, 0);
    head.write(type, 4, 'ascii');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
    return Buffer.concat([head, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = depth;
  ihdr[9] = colorType;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    ...(palette ? [chunk('PLTE', Buffer.from(palette))] : []),
    ...(trns ? [chunk('tRNS', Buffer.from(trns))] : []),
    chunk('IDAT', deflateSync(Buffer.concat(rows.map((r) => Buffer.from([0, ...r]))))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('png decoder bit depths', () => {
  it('reads 4-bit indexed colour with tRNS palette alpha (odd width keeps row padding)', () => {
    const png = rawPng({
      width: 3,
      height: 2,
      depth: 4,
      colorType: 3,
      palette: [255, 0, 0, 0, 255, 0, 0, 0, 255],
      trns: [0, 128],
      rows: [
        [0x01, 0x20],
        [0x22, 0x10],
      ],
    });
    const d = decodePng(png).data;
    const px = (i) => Array.from(d.subarray(i * 4, i * 4 + 4));
    expect(px(0)).toEqual([255, 0, 0, 0]); // index 0, transparent
    expect(px(1)).toEqual([0, 255, 0, 128]);
    expect(px(2)).toEqual([0, 0, 255, 255]);
    expect(px(3)).toEqual([0, 0, 255, 255]);
    expect(px(5)).toEqual([0, 255, 0, 128]);
  });
  it('reads 1-bit and 2-bit indexed and gray', () => {
    const one = rawPng({
      width: 9,
      height: 1,
      depth: 1,
      colorType: 3,
      palette: [0, 0, 0, 9, 9, 9],
      rows: [[0b10101010, 0b10000000]],
    });
    const d1 = decodePng(one).data;
    expect([0, 1, 8].map((i) => d1[i * 4])).toEqual([9, 0, 9]);
    const gray2 = rawPng({ width: 4, height: 1, depth: 2, colorType: 0, rows: [[0b00011011]] });
    expect(Array.from(decodePng(gray2).data).filter((_, i) => i % 4 === 0)).toEqual([
      0, 85, 170, 255,
    ]);
  });
  it('reads 16-bit RGB with a tRNS colour key', () => {
    const png = rawPng({
      width: 2,
      height: 1,
      depth: 16,
      colorType: 2,
      trns: [0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc],
      rows: [[0x12, 0x34, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xff, 0, 0, 0, 0]],
    });
    expect(Array.from(decodePng(png).data)).toEqual([0x12, 0x56, 0x9a, 0, 255, 0, 0, 255]);
  });
  it('rejects interlaced and invalid depth/type combinations', () => {
    expect(() =>
      decodePng(rawPng({ width: 1, height: 1, depth: 4, colorType: 2, rows: [[0, 0]] })),
    ).toThrow('cannot have bit depth');
  });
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

const WHITE = [255, 255, 255, 255];
const OUTLINE = [60, 30, 0, 255];
const GOLD = [250, 180, 0, 255];

/** A 22×22-cell coin (about 18 cells wide) on a white background; one white highlight cell is enclosed by the coin. */
function coinCells() {
  const n = 22;
  const cells = Array.from({ length: n * n }, () => WHITE);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x - 10.5, y - 10.5);
      if (d <= 8.8) cells[y * n + x] = d > 7.8 ? OUTLINE : GOLD;
    }
  }
  cells[9 * n + 9] = WHITE; // interior highlight, not connected to the background
  return { n, cells };
}

/** Enlarges cells to a square image with slightly uneven cell widths (53-61 px like AI pixel art). */
function enlargeCells({ n, cells }, size = 1254) {
  const edges = Array.from({ length: n + 1 }, (_, i) =>
    Math.round((i * size) / n + (i % 3 === 1 ? 3 : i % 3 === 2 ? -3 : 0)),
  );
  edges[0] = 0;
  edges[n] = size;
  const data = new Uint8Array(size * size * 4);
  for (let cy = 0; cy < n; cy++) {
    for (let cx = 0; cx < n; cx++) {
      for (let y = edges[cy]; y < edges[cy + 1]; y++)
        for (let x = edges[cx]; x < edges[cx + 1]; x++)
          data.set(cells[cy * n + cx], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}

describe('native grid (22-cell art on white, 1254 px)', () => {
  const coin = enlargeCells(coinCells());
  it('removes the flat white background but keeps the enclosed white highlight', () => {
    const { img, changed } = removeFlatBackground(coin);
    expect(changed).toBeGreaterThan(0);
    expect(img.data[3]).toBe(0); // corner
    const mid = (Math.round((9.5 * 1254) / 22) * 1254 + Math.round((9.5 * 1254) / 22)) * 4;
    expect(Array.from(img.data.subarray(mid, mid + 4))).toEqual(WHITE);
  });
  it('reads the native sprite, crops it and centres it 1x in 32x32 without blending', () => {
    const r = downscale(removeFlatBackground(coin).img, [32, 32], 'icon');
    expect(r.method).toMatch(/^native grid .*cells, bbox \d+x\d+, placed 1x/);
    expect(r.warn).toBeUndefined();
    expect([r.img.width, r.img.height]).toEqual([32, 32]);
    const colours = new Set();
    let opaque = 0;
    for (let i = 0; i < r.img.data.length; i += 4) {
      if (r.img.data[i + 3] === 255) {
        opaque++;
        colours.add(r.img.data.subarray(i, i + 3).join(','));
      }
    }
    expect(colours).toEqual(new Set(['255,255,255', '60,30,0', '250,180,0'])); // exactly the source colours
    // the coin is about 18 cells across: centred, with transparent margins
    expect(r.img.data[3]).toBe(0);
    const row = 16;
    let first = -1,
      last = -1;
    for (let x = 0; x < 32; x++)
      if (r.img.data[(row * 32 + x) * 4 + 3] === 255) {
        if (first < 0) first = x;
        last = x;
      }
    expect(last - first + 1).toBeGreaterThanOrEqual(15);
    expect(last - first + 1).toBeLessThanOrEqual(18);
    expect(Math.abs(first - (31 - last))).toBeLessThanOrEqual(1);
    expect(opaque).toBeGreaterThan(150);
  });
  it('uses the largest integer scale for a small sprite and mode-downscales a big one', () => {
    const small = { width: 10, height: 8, data: new Uint8Array(10 * 8 * 4).fill(255) };
    const r = fitIcon(small, [32, 32]);
    expect(r.note).toMatch(/placed 3x/); // 30x24 in 32x32
    const big = { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4).fill(255) };
    big.data.set([9, 9, 9, 255], 0);
    expect(fitIcon(big, [32, 32]).note).toMatch(/mode-downscaled \/2/);
    const blocks = { width: 4, height: 2, data: new Uint8Array(4 * 2 * 4) };
    for (const [x, y, c] of [
      [0, 0, 5],
      [1, 0, 5],
      [0, 1, 5],
      [1, 1, 7],
      [2, 0, 0],
      [3, 1, 0],
    ]) {
      blocks.data.set(c ? [c, c, c, 255] : [0, 0, 0, 0], (y * 4 + x) * 4);
    }
    expect(Array.from(modeDownscale(blocks, 2).data.subarray(0, 4))).toEqual([5, 5, 5, 255]); // mode, not the 5/7 average
  });
});

describe('icon aspect ratio', () => {
  // Square art drawn on a grid with cells 24 wide and 12 tall: read as pixels it would come out twice as tall.
  const stretched = () => {
    const w = 1200;
    const img = solid(w, w, [0, 0, 0, 0]);
    const cx = w / 2;
    for (let y = 120; y < 1080; y++)
      for (let x = 120; x < 1080; x++) {
        const gx = Math.floor(x / 24) * 24 + 12;
        const gy = Math.floor(y / 12) * 12 + 6;
        const d = Math.hypot(gx - cx, gy - cx);
        if (d < 480 && d > 300)
          img.data.set([200 + ((gx / 24 + gy / 12) % 2) * 40, 150, 20, 255], (y * w + x) * 4);
      }
    return img;
  };
  it('keeps the proportions of an original whose detected grid cells are not square', () => {
    const r = downscale(stretched(), [32, 32], 'icon');
    const b = opaqueBounds(r.img);
    expect(Math.abs(b.width - b.height)).toBeLessThanOrEqual(1);
    expect(b.width).toBeGreaterThanOrEqual(30);
  });
  it('fits a non-square content box inside the frame, centred, undistorted (200x100 -> 32x16)', () => {
    const img = solid(300, 300, [0, 0, 0, 0]);
    for (let y = 100; y < 200; y++)
      for (let x = 50; x < 250; x++) img.data.set([10, 200, 30, 255], (y * 300 + x) * 4);
    const r = fitPainted(img, [32, 32]);
    expect(opaqueBounds(r.img)).toEqual({ x: 0, y: 8, width: 32, height: 16 });
  });
  it('a 1254px painted original with a tall box stays tall in the atlas frame', () => {
    const img = solid(1254, 1254, [255, 0, 255, 255]); // magenta ground
    for (let y = 100; y < 1100; y++)
      for (let x = 400; x < 800; x++) img.data.set([200, 40, 40, 255], (y * 1254 + x) * 4);
    const r = downscale(magentaToAlpha(img).img, [32, 32], 'icon');
    const b = opaqueBounds(r.img);
    expect(b.height).toBeGreaterThan(b.width * 2); // 400x1000 stays about 2.5:1
  });
});

describe('downscale', () => {
  it('recovers a 32-cell grid from a 1254px non-integer-multiple original with a margin', () => {
    const { cells, big } = synthArt(32, 1254, 6);
    const r = downscale(big, [32, 32]);
    expect(r.method).toMatch(/grid/);
    expect(Array.from(r.img.data)).toEqual(Array.from(cells.data));
  });
  it('falls back to a box average when no grid matches (smooth gradient)', () => {
    const img = solid(100, 100, [0, 0, 0, 255]);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) img.data.set([x * 2, y * 2, 100, 255], (y * 100 + x) * 4);
    const r = downscale(img, [10, 10]);
    expect(r.method).toBe('box');
    expect(r.warn).toMatch(/blurry/);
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
    expect(log.some((l) => l.includes('native grid'))).toBe(true);
    const first = [outText('icons/ui.png'), outText('manifest.json')];
    const r2 = runImport(opts());
    expect(r2.counts.written).toBe(0);
    expect(
      outText('icons/ui.png').equals(first[0]) && outText('manifest.json').equals(first[1]),
    ).toBe(true);
  });
  it('--from takes only the listed pixel_art files, over the docs original, and logs the source', () => {
    put('ui', 'icon_gold.png', solid(8, 8, [1, 2, 3, 255]));
    put('ui', 'icon_food.png', solid(8, 8, [4, 5, 6, 255]));
    mkdirSync(join(root, 'pa/drafts/x'), { recursive: true });
    writeFileSync(join(root, 'pa/drafts/x/icon_gold.png'), encodePng(solid(8, 8, [9, 9, 9, 255])));
    writeFileSync(join(root, 'pa/drafts/x/icon_food.png'), encodePng(solid(8, 8, [7, 7, 7, 255])));
    writeFileSync(
      join(root, 'list.json'),
      JSON.stringify({ 'ui/icon_gold': 'drafts/x/icon_gold.png' }),
    );
    runImport(opts({ from: join(root, 'pa'), fromList: join(root, 'list.json') }));
    const atlas = decodePng(outText('icons/ui.png'));
    expect(Array.from(atlas.data.subarray(0, 4))).toEqual([4, 5, 6, 255]); // icon_food: docs (not listed)
    expect(Array.from(atlas.data.subarray(8 * 4, 8 * 4 + 4))).toEqual([9, 9, 9, 255]); // icon_gold: pixel_art
    expect(log).toContain('source ui/icon_gold <- pixel_art/drafts/x/icon_gold.png');
    writeFileSync(join(root, 'list.json'), JSON.stringify({ 'ui/icon_gold': 'drafts/none.png' }));
    expect(() =>
      runImport(opts({ from: join(root, 'pa'), fromList: join(root, 'list.json') })),
    ).toThrow(/does not exist/);
  });
  it('maps to the project palette in <out>/palette by default; --no-palette and --skip', () => {
    mkdirSync(join(root, 'out/palette'), { recursive: true });
    writeFileSync(
      join(root, 'out/palette/living-world-32.gpl'),
      'GIMP Palette\nName: t\n  0   0   0\ta\n255 255 255\tb\n',
    );
    put('ui', 'icon_gold.png', solid(8, 8, [200, 190, 180, 255]));
    put('ui', 'icon_food.png', solid(8, 8, [10, 20, 30, 255]));
    runImport(opts({ skip: ['ui/icon_food'] }));
    const px = (rel) => Array.from(decodePng(outText(rel)).data.subarray(0, 4));
    expect(px('icons/ui.png')).toEqual([255, 255, 255, 255]);
    expect(log.some((l) => l.includes('--skip'))).toBe(true);
    runImport(opts({ noPalette: true }));
    expect(px('icons/ui.png')).toEqual([10, 20, 30, 255]);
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
    // a hash chosen once stays the same (deterministic, no local state)
    const again = runImport(opts({ skillIcons: table }));
    expect(again.manifest.icons.skills.frames).toEqual(r.manifest.icons.skills.frames);
    expect(Object.keys(r.manifest.icons.skills.frames)).toContain(skillIconHash('guard'));
    expect(skillIconHash('guard')).toMatch(/^[0-9a-f]{12}$/);
  });
  it('maps the misnamed shield.png original to guard with a warning', () => {
    put('skills', 'shield.png', solid(8, 8, [8, 8, 8, 255]));
    const table = join(root, 'table.json');
    writeFileSync(table, JSON.stringify({ guard: 'abcdef012345' }));
    const r = runImport(opts({ skillIcons: table }));
    expect(r.errors).toBe(0);
    expect(Object.keys(r.manifest.icons.skills.frames)).toEqual(['abcdef012345']);
    expect(log.some((l) => l.startsWith('warn') && l.includes('shield.png'))).toBe(true);
  });
  it('keeps a map cover smaller than the spec as is (no palette, real size in the manifest)', () => {
    mkdirSync(join(root, 'docs/design/assets/src/map'), { recursive: true });
    const def = JSON.parse(readFileSync(join(root, 'docs/design/prompts/assets.json'), 'utf8'));
    def.groups.map = {
      kind: 'icon',
      size: 8,
      entries: [
        { id: 'world_base', special: 'mapcover', size: [32, 32], save: 'map/world_base.png' },
      ],
    };
    writeFileSync(join(root, 'docs/design/prompts/assets.json'), JSON.stringify(def));
    put('map', 'world_base.png', solid(16, 16, [10, 20, 30, 255]));
    const r = runImport(opts());
    expect(r.errors).toBe(0);
    expect(r.manifest.map.world_base).toEqual({
      src: 'map/world_base.png',
      size: [16, 16],
      bounds: [0, 0, 100, 100],
    });
    expect(Array.from(decodePng(outText('map/world_base.png')).data.subarray(0, 4))).toEqual([
      10, 20, 30, 255,
    ]);
  });
  it('imports a battlefield background: 2x grid halved, own colours kept (no palette), indexed PNG, manifest entry', () => {
    mkdirSync(join(root, 'docs/design/assets/src/battlefields'), { recursive: true });
    mkdirSync(join(root, 'out/palette'), { recursive: true });
    writeFileSync(
      join(root, 'out/palette/living-world-32.gpl'),
      'GIMP Palette\nName: t\n#\n  0   0   0 black\n255 255 255 white\n',
    );
    const def = JSON.parse(readFileSync(join(root, 'docs/design/prompts/assets.json'), 'utf8'));
    def.groups.battlefields = {
      kind: 'battlefield',
      size: [4, 2],
      save: 'battlefields/{id}.png',
      entries: [{ id: 'forest' }],
    };
    writeFileSync(join(root, 'docs/design/prompts/assets.json'), JSON.stringify(def));
    const small = { width: 4, height: 2, data: new Uint8Array(4 * 2 * 4) };
    for (let i = 0; i < 8; i++) small.data.set([40 + i * 20, 90, 30 + i, 255], i * 4);
    put('battlefields', 'forest.png', resizeNearest(small, 8, 4));
    const r = runImport(opts());
    expect(r.errors).toBe(0);
    expect(r.manifest.battlefields.forest).toEqual({
      src: 'battlefields/forest.png',
      size: [4, 2],
    });
    const png = outText('battlefields/forest.png');
    expect(png[25]).toBe(3); // colour type 3: indexed
    expect(Array.from(decodePng(png).data)).toEqual(Array.from(small.data));
  });
  it('skips missing originals and errors on too-small originals and unknown ids', () => {
    put('ui', 'icon_gold.png', solid(4, 4, [1, 2, 3, 255]));
    put('ui', 'mystery.png', solid(8, 8, [1, 2, 3, 255]));
    const r = runImport(opts());
    expect(r.errors).toBe(2);
    expect(r.manifest.icons).toEqual({});
  });
  it('does not write box-only outputs unless --allow-box', () => {
    const grad = solid(100, 100, [0, 0, 0, 255]);
    for (let y = 0; y < 100; y++)
      for (let x = 0; x < 100; x++) grad.data.set([x * 2, y * 2, 100, 255], (y * 100 + x) * 4);
    put('ui', 'icon_gold.png', grad);
    const r = runImport(opts());
    expect(r.counts.skippedBox).toBe(1);
    expect(r.errors).toBe(0);
    expect(existsSync(join(root, 'out/icons/ui.png'))).toBe(false);
    expect(log.some((l) => l.startsWith('skip') && l.includes('--allow-box'))).toBe(true);
    const forced = runImport(opts({ allowBox: true }));
    expect(forced.counts.skippedBox).toBe(0);
    expect(existsSync(join(root, 'out/icons/ui.png'))).toBe(true);
  });
  it('--only processes the listed assets, keeps other atlases and re-packs a whole group', () => {
    put('ui', 'icon_gold.png', solid(8, 8, [1, 2, 3, 255]));
    put('ui', 'icon_food.png', solid(8, 8, [4, 5, 6, 255]));
    put('skills', 'skill_generic.png', solid(8, 8, [7, 7, 7, 255]));
    runImport(opts());
    log.length = 0;
    const r = runImport(opts({ only: ['skills/skill_generic'] }));
    expect(Object.keys(r.manifest.icons).sort()).toEqual(['skills', 'ui']);
    expect(log.some((l) => l.includes('icon_gold'))).toBe(false);
    log.length = 0;
    const r2 = runImport(opts({ only: ['ui/icon_gold'] }));
    expect(Object.keys(r2.manifest.icons.ui.frames)).toEqual(['icon_food', 'icon_gold']);
    expect(r2.manifest.icons.skills).toBeDefined();
    expect(() => runImport(opts({ only: ['ui/nope'] }))).toThrow('unknown asset');
  });
});

describe('scenes group (CLT-121)', () => {
  it('lists only scene webp files that exist under outDir', async () => {
    const { sceneManifest, sceneDefOf, unknownScenes } = await import('./import-scenes.mjs');
    const def = sceneDefOf({
      groups: { scenes: { size: [1280, 720], entries: [{ id: 'scene_a' }, { id: 'scene_b' }] } },
    });
    const dir = mkdtempSync(join(tmpdir(), 'scenes-'));
    try {
      mkdirSync(join(dir, 'scenes'), { recursive: true });
      writeFileSync(join(dir, 'scenes', `${def.ids[0]}.webp`), 'x');
      expect(sceneManifest(dir, def)).toEqual({
        scene_a: { src: 'scenes/scene_a.webp', size: [1280, 720] },
      });
      expect(() => sceneDefOf({ groups: {} })).toThrow('no "scenes" group');
      expect(unknownScenes(join(dir, 'none'), def.ids)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });
});
