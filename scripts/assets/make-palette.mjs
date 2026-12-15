#!/usr/bin/env node
// Derives the project palette (32 colours) from the approved originals: import without a palette,
// weight every colour, median cut, then weighted k-means refinement. No dependencies, deterministic.
// Usage: node scripts/assets/make-palette.mjs [--docs <dir>] [--out public/assets/palette/living-world-32.gpl] [--colors 32]
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { argv, env } from 'node:process';
import { pathToFileURL } from 'node:url';
import { decodePng } from './png.mjs';
import { runImport } from './import-assets.mjs';

const SHEET_WEIGHT = 4;
const CH = [0.8, 1, 0.6]; // channel scale for distances (green counts most, blue least)

/** Colours of one image as Map(rgb int -> share of the image's opaque pixels). */
export function histogram(img) {
  const m = new Map();
  let n = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] !== 255) continue;
    const k = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    m.set(k, (m.get(k) ?? 0) + 1);
    n++;
  }
  for (const [k, v] of m) m.set(k, v / n);
  return m;
}

/**
 * Pools per-image histograms into [{c:[r,g,b], w}]. Each image counts the same (shares, not pixel
 * counts) and a colour's weight is the square root of its share, so a small but distinct hue
 * (potion highlight, coin edge) is not drowned by big flat areas.
 */
export function pool(hists) {
  const all = new Map();
  for (const h of hists) for (const [k, s] of h) all.set(k, (all.get(k) ?? 0) + Math.sqrt(s));
  return [...all]
    .sort((a, b) => a[0] - b[0])
    .map(([k, w]) => ({ c: [k >> 16, (k >> 8) & 255, k & 255], w }));
}

const dist = (a, b) => CH.reduce((s, f, i) => s + (f * (a[i] - b[i])) ** 2, 0);

function range(box) {
  const lo = [255, 255, 255];
  const hi = [0, 0, 0];
  for (const p of box)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.c[i]);
      hi[i] = Math.max(hi[i], p.c[i]);
    }
  return CH.map((f, i) => f * (hi[i] - lo[i]));
}

/** Weighted median cut to `n` boxes, then k-means (`iters` rounds) on the weighted colours. */
export function quantize(points, n = 32, iters = 12) {
  let boxes = [points];
  while (boxes.length < n) {
    let bi = -1;
    let best = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      const r = Math.max(...range(b));
      const score = r * r * b.reduce((s, p) => s + p.w, 0);
      if (score > best) {
        best = score;
        bi = i;
      }
    });
    if (bi < 0) break;
    const b = boxes[bi];
    const r = range(b);
    const ch = r.indexOf(Math.max(...r));
    const sorted = [...b].sort(
      (p, q) => p.c[ch] - q.c[ch] || p.c[0] - q.c[0] || p.c[1] - q.c[1] || p.c[2] - q.c[2],
    );
    const half = sorted.reduce((s, p) => s + p.w, 0) / 2;
    let acc = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      acc += sorted[i].w;
      cut = i + 1;
      if (acc >= half) break;
    }
    boxes.splice(bi, 1, sorted.slice(0, cut), sorted.slice(cut));
  }
  const mean = (b) => {
    const w = b.reduce((s, p) => s + p.w, 0);
    return [0, 1, 2].map((i) => b.reduce((s, p) => s + p.c[i] * p.w, 0) / w);
  };
  let cent = boxes.map(mean);
  for (let it = 0; it < iters; it++) {
    const groups = cent.map(() => []);
    for (const p of points) {
      let bj = 0;
      let bd = Infinity;
      cent.forEach((c, j) => {
        const d = dist(c, p.c);
        if (d < bd) {
          bd = d;
          bj = j;
        }
      });
      groups[bj].push(p);
    }
    cent = groups.map((g, j) => (g.length ? mean(g) : cent[j]));
  }
  const rgb = [...new Set(cent.map((c) => c.map((v) => Math.round(v)).join(',')))].map((s) =>
    s.split(',').map(Number),
  );
  const luma = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return rgb.sort((a, b) => luma(a) - luma(b) || a[0] - b[0]);
}

const hex = (c) =>
  c
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();

export function gplText(colors, sourceNote) {
  const head = `GIMP Palette
Name: Living World 32 (custom)
Columns: 8
# Custom 32-colour project palette, derived from the approved art (owner decision 2026-12-15, design/25).
# Made by scripts/assets/make-palette.mjs: ${sourceNote}
# Method: import every original without a palette, pool the opaque colours (each icon counts the same and a sprite sheet counts 4 icons,
#   colour weight = sqrt of its share so small hues survive), weighted median cut to 32, then 12 rounds
#   of weighted k-means. Own work, no third-party palette, no licence restriction.
# Regenerate with: node scripts/assets/make-palette.mjs   (then re-run pnpm assets:import)
# Magenta #FF00FF is not in it (chroma key).
`;
  return (
    head +
    colors
      .map(
        (c, i) =>
          `${c.map((v) => String(v).padStart(3)).join(' ')}\tlw-${String(i).padStart(2, '0')} #${hex(c)}`,
      )
      .join('\n') +
    '\n'
  );
}

/** Collects the opaque colour histograms of every PNG the import wrote (atlases, sheets, fx). */
function collect(dir, hists = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) collect(p, hists);
    else if (f.endsWith('.png')) {
      const img = decodePng(readFileSync(p));
      // Icon atlases: one image per 32x32 frame, so every icon weighs the same as a sprite sheet.
      if (dir.endsWith('icons') && img.height === 32) {
        for (let x = 0; x + 32 <= img.width; x += 32) {
          const d = new Uint8Array(32 * 32 * 4);
          for (let r = 0; r < 32; r++)
            d.set(
              img.data.subarray((r * img.width + x) * 4, (r * img.width + x + 32) * 4),
              r * 128,
            );
          const h = histogram({ data: d });
          if (h.size) hists.push(h);
        }
      } else {
        // A sprite sheet carries a whole character (skin, cloth, fur): it counts SHEET_WEIGHT icons.
        const h = histogram(img);
        for (const [k, v] of h) h.set(k, v * SHEET_WEIGHT);
        hists.push(h);
      }
    }
  }
  return hists;
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  const a = argv.slice(2);
  const opt = (k, d) => (a.includes(k) ? a[a.indexOf(k) + 1] : d);
  const docs = opt('--docs', env.LW_DOCS_DIR ?? '../docs');
  const out = opt('--out', 'public/assets/palette/living-world-32.gpl');
  const n = Number(opt('--colors', 32));
  const tmp = mkdtempSync(join(tmpdir(), 't261215-pal-'));
  try {
    const r = runImport({
      docsDir: docs,
      outDir: tmp,
      noPalette: true,
      mapFile: join(tmp, 'skills.json'),
      log: () => {},
    });
    const hists = collect(tmp);
    const colors = quantize(pool(hists), n);
    writeFileSync(
      out,
      gplText(
        colors,
        `${hists.length} images, ${hists.reduce((s, h) => s + h.size, 0)} colour entries, ${r.counts.written} files imported`,
      ),
    );
    console.log(`wrote ${out}: ${colors.length} colours from ${hists.length} images`);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
