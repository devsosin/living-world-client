import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runImport } from './import-assets.mjs';
import { binarizeAlpha, inspect, magentaToAlpha, planResize, resizeNearest } from './process.mjs';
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
  it('scales integer multiples without warning', () =>
    expect(planResize([32, 32], [16, 16])).toEqual({
      kind: 'scale',
      warnings: [],
      mid: undefined,
    }));
  it('warns on non-integer multiples and snaps', () => {
    const p = planResize([50, 50], [16, 16]);
    expect(p.mid).toEqual([48, 48]);
    expect(p.warnings).toHaveLength(1);
  });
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

describe('runImport', () => {
  let root;
  const log = [];
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'cl82-'));
    log.length = 0;
    mkdirSync(join(root, 'docs/design/prompts'), { recursive: true });
    mkdirSync(join(root, 'docs/design/assets/src/ui'), { recursive: true });
    const def = {
      anim: {},
      groups: {
        ui: {
          kind: 'icon',
          size: 16,
          save: 'icons/ui/{id}.png',
          entries: [{ id: 'icon_gold' }, { id: 'icon_food' }],
        },
      },
    };
    writeFileSync(join(root, 'docs/design/prompts/assets.json'), JSON.stringify(def));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const opts = () => ({
    docsDir: join(root, 'docs'),
    outDir: join(root, 'out'),
    mapFile: join(root, 'map.json'),
    log: (l) => log.push(l),
  });
  const put = (name, img) =>
    writeFileSync(join(root, 'docs/design/assets/src/ui', name), encodePng(img));

  it('downscales, registers in the manifest, skips missing originals, and is idempotent', () => {
    put('icon_gold.png', solid(32, 32, [200, 160, 20, 255]));
    const r1 = runImport(opts());
    expect(r1.counts).toMatchObject({ written: 1, skipped: 1, errors: 0 });
    const out = decodePng(readFileSync(join(root, 'out/icons/ui/icon_gold.png')));
    expect([out.width, out.height]).toEqual([16, 16]);
    expect(r1.manifest.icons.ui.ids).toEqual(['icon_gold']);
    expect(log.some((l) => l.startsWith('warn') && l.includes('differs from target'))).toBe(true);
    const first = readFileSync(join(root, 'out/manifest.json'), 'utf8');
    const r2 = runImport(opts());
    expect(r2.counts).toMatchObject({ written: 0, unchanged: 1 });
    expect(readFileSync(join(root, 'out/manifest.json'), 'utf8')).toBe(first);
  });
  it('passes files already at target size through unchanged', () => {
    const img = solid(16, 16, [1, 2, 3, 255]);
    put('icon_food.png', img);
    runImport(opts());
    expect(
      Array.from(decodePng(readFileSync(join(root, 'out/icons/ui/icon_food.png'))).data),
    ).toEqual(Array.from(img.data));
    expect(log.some((l) => l.startsWith('warn'))).toBe(false);
  });
  it('errors on too-small originals and unknown ids, writes nothing for them', () => {
    put('icon_gold.png', solid(8, 8, [1, 2, 3, 255]));
    put('mystery.png', solid(16, 16, [1, 2, 3, 255]));
    const r = runImport(opts());
    expect(r.errors).toBe(2);
    expect(existsSync(join(root, 'out/icons/ui/icon_gold.png'))).toBe(false);
  });
});
