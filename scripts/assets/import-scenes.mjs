#!/usr/bin/env node
/* global Image, document -- the encode callback runs inside the headless browser page */
// Scene backgrounds (CLT-121): docs originals (16:9 PNG, ~2 MB) -> public/assets/scenes/<id>.webp (1280x720).
// The originals are painted 2D-animation style art (not pixel art), so they are resized and re-encoded, not palette-mapped.
// No npm dependency beyond Playwright (already a devDependency): headless Chromium does the resize and WebP encode.
// Run through `pnpm assets:scenes`; `pnpm assets:import` keeps the `scenes` manifest group but does not re-encode.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { argv, env, exit } from 'node:process';
import { pathToFileURL } from 'node:url';

export const SCENE_QUALITY = 0.8;
export const SCENE_GROUP = 'scenes';

/**
 * The `scenes` group of docs `design/prompts/assets.json` (the single definition, design/25): ids and web size.
 * @returns {{ids: string[], size: [number, number]}}
 */
export function loadSceneDef(docsDir) {
  const defPath = join(resolve(docsDir), 'design/prompts/assets.json');
  if (!existsSync(defPath)) throw new Error(`assets.json not found: ${defPath}`);
  return sceneDefOf(JSON.parse(readFileSync(defPath, 'utf8')));
}

/** Reads the `scenes` group out of a parsed assets.json; a missing group is an error (no built-in list). */
export function sceneDefOf(def) {
  const g = def.groups?.[SCENE_GROUP];
  if (!g || !Array.isArray(g.entries) || !Array.isArray(g.size))
    throw new Error('assets.json has no "scenes" group (update the docs checkout)');
  return { ids: g.entries.map((e) => e.id), size: [g.size[0], g.size[1]] };
}

/** Manifest `scenes` group: the ids whose webp exists under outDir (a missing one makes the client fall back to flat colour). */
export function sceneManifest(outDir, { ids, size }) {
  const out = {};
  for (const id of ids) {
    if (existsSync(join(outDir, 'scenes', `${id}.webp`)))
      out[id] = { src: `scenes/${id}.webp`, size };
  }
  return out;
}

/** Original files whose id is not in the scenes group (typos, unplanned scenes). */
export function unknownScenes(srcDir, ids) {
  if (!existsSync(srcDir)) return [];
  return readdirSync(srcDir)
    .filter((f) => f.endsWith('.png'))
    .map((f) => f.slice(0, -4))
    .filter((id) => !ids.includes(id));
}

async function encode(page, png, size) {
  const b64 = await page.evaluate(
    async ([data, w, h, q]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${data}`;
      await img.decode();
      if (Math.abs(img.width / img.height - w / h) > 0.01)
        throw new Error(`not 16:9: ${img.width}x${img.height}`);
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      const blob = await new Promise((r) => c.toBlob(r, 'image/webp', q));
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000)
        s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return btoa(s);
    },
    [png.toString('base64'), size[0], size[1], SCENE_QUALITY],
  );
  return Buffer.from(b64, 'base64');
}

export async function importScenes({
  docsDir,
  outDir,
  def = loadSceneDef(docsDir),
  log = console.log,
}) {
  const srcDir = join(resolve(docsDir), 'design/assets/src/scenes');
  let errors = 0;
  for (const id of unknownScenes(srcDir, def.ids)) {
    log(`error scenes/${id}.png: id is not in assets.json scenes`);
    errors++;
  }
  const todo = def.ids.filter((id) => existsSync(join(srcDir, `${id}.png`)));
  if (!todo.length) {
    log('no scene originals found');
    return { written: 0, errors };
  }
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<canvas></canvas>');
  let written = 0;
  try {
    for (const id of todo) {
      try {
        const webp = await encode(page, readFileSync(join(srcDir, `${id}.png`)), def.size);
        mkdirSync(join(outDir, 'scenes'), { recursive: true });
        writeFileSync(join(outDir, 'scenes', `${id}.webp`), webp);
        written++;
        log(`write scenes/${id} -> scenes/${id}.webp (${(webp.length / 1024).toFixed(0)} KB)`);
      } catch (e) {
        errors++;
        log(`error scenes/${id}: ${e.message}`);
      }
    }
  } finally {
    await browser.close();
  }
  return { written, errors };
}

if (argv[1] && import.meta.url === pathToFileURL(argv[1]).href) {
  const docsDir = env.LW_DOCS_DIR ?? '../docs';
  const outDir = 'public/assets';
  const def = loadSceneDef(docsDir);
  const r = await importScenes({ docsDir, outDir, def });
  // Only the `scenes` group of manifest.json changes here; the rest is the PNG importer's.
  const mp = join(outDir, 'manifest.json');
  const m = JSON.parse(readFileSync(mp, 'utf8'));
  m.scenes = sceneManifest(outDir, def);
  writeFileSync(mp, JSON.stringify(m, null, 2) + '\n');
  exit(r.errors ? 1 : 0);
}
