#!/usr/bin/env node
// Asset importer (CLT-82): docs originals -> public/assets + manifest.json. No dependencies.
// Rules: ../docs/design/prompts/README.md (원본 보관과 가져오기), ../docs/design/25-art-assets.md (후처리 순서).
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { argv, env, exit } from 'node:process';
import { pathToFileURL } from 'node:url';
import { decodePng, encodePng } from './png.mjs';
import {
  binarizeAlpha,
  inspect,
  magentaToAlpha,
  mapPalette,
  parseGpl,
  planResize,
  resizeNearest,
} from './process.mjs';

const SPRITE_GROUPS = ['monsters', 'bosses', 'characters', 'weapons', 'mercenaries'];
const FPS = { idle: 6, move: 8, attack: 10, hit: 8, death: 6, cast: 10 };
const LOOP = new Set(['idle', 'move']);

/** Flattens assets.json into [{group,id,size,out,kind,...}] with the expected output size per file. */
export function listAssets(def) {
  const list = [];
  for (const [group, g] of Object.entries(def.groups)) {
    for (const e of g.entries) {
      const a = { group, id: e.id, kind: g.kind, hashed: false, plain: false };
      if (g.kind === 'sheet' || g.kind === 'overlay') {
        a.size = [g.frame * g.cols, g.frame * g.rows.length];
        a.frame = g.frame;
        a.rows = g.rows;
      } else if (g.kind === 'fx') {
        a.size = [e.frame[0] * e.frames, e.frame[1]];
        a.frame = e.frame;
        a.frames = e.frames;
      } else if (g.kind === 'banner') a.size = g.size;
      else if (e.special === 'mapcover') {
        a.size = e.size;
        a.plain = true; // cover illustration: no alpha/palette processing
      } else a.size = [g.size, g.size];
      let save = e.save ?? g.save;
      if (g.hashed) {
        if (g.saveFixed?.[e.id]) save = g.saveFixed[e.id];
        else a.hashed = true;
      }
      a.save = save?.replace('{id}', e.id).replace('{sub}', e.sub ?? '');
      a.sub = e.sub;
      a.iconSize = g.size;
      list.push(a);
    }
  }
  return list;
}

function skillHash(map, id, mapFile, write) {
  if (!map[id]) {
    const used = new Set(Object.values(map));
    let h;
    do h = randomBytes(6).toString('hex');
    while (used.has(h));
    map[id] = h;
    if (write) writeFileSync(mapFile, JSON.stringify(map, null, 2) + '\n');
  }
  return map[id];
}

/** Builds manifest.json content from the files that exist under outDir. */
export function buildManifest(assets, outDir, hasPalette) {
  const m = { version: 1, scale: { art_px_per_map_unit: 16 } };
  if (hasPalette) m.palette = 'palette/living-world-32.gpl';
  m.sprites = Object.fromEntries(SPRITE_GROUPS.map((g) => [g, {}]));
  m.map = {};
  m.fx = {};
  m.icons = {};
  m.tiles = {};
  m.banners = {};
  m.fallbacks = {
    items: {
      consumable: 'item_generic_consumable',
      material: 'item_generic_material',
      weapon: 'item_generic_weapon',
      armor: 'item_generic_armor',
      accessory: 'item_generic_accessory',
    },
    skills: 'skill_generic',
  };
  for (const a of assets) {
    if (!a.outPath || !existsSync(join(outDir, a.outPath))) continue;
    if (SPRITE_GROUPS.includes(a.group)) {
      m.sprites[a.group][a.id] = {
        src: `sprites/${a.group}/${a.id}.png`,
        frame: [a.frame, a.frame],
        anchor: [a.frame / 2, (a.frame * 7) / 8],
        facing: 'right',
        animations: Object.fromEntries(
          a.rows.map((r, row) => {
            const o = { row, frames: a.anim[r].frames, fps: FPS[r], loop: LOOP.has(r) };
            if (r === 'death') o.hold_last = true;
            return [r, o];
          }),
        ),
      };
    } else if (a.kind === 'fx') {
      m.fx[a.id] = { src: a.outPath, frame: a.frame, frames: a.frames, fps: 12 };
    } else if (a.plain) {
      m.map[a.id] = { src: a.outPath, size: a.size, bounds: [0, 0, 100, 100] };
    } else if (a.kind === 'tile') {
      (m.tiles[a.sub] ??= { size: a.size[0], ids: [] }).ids.push(a.id);
    } else if (a.kind === 'banner') {
      (m.banners.ids ??= []).push(a.id);
      m.banners.size = a.size;
    } else if (a.kind === 'icon') {
      const icons = (m.icons[a.group] ??=
        a.group === 'skills'
          ? { size: a.iconSize, ids: [], hashed: true }
          : { size: a.iconSize, ids: [] });
      // Skill icons keep no id list (hash names must not reveal skill ids, design/25); generic fallback is by name.
      if (a.group !== 'skills') icons.ids.push(a.id);
    }
  }
  return m;
}

/**
 * Runs the import. opts: {docsDir, outDir, palette?, dryRun?, log?, mapFile?}
 * @returns {{counts:Record<string,number>, errors:number, manifest:object}}
 */
export function runImport(opts) {
  const log = opts.log ?? console.log;
  const docs = resolve(opts.docsDir);
  const outDir = resolve(opts.outDir);
  const srcDir = join(docs, 'design/assets/src');
  const defPath = join(docs, 'design/prompts/assets.json');
  if (!existsSync(defPath))
    throw new Error(`assets.json not found: ${defPath} (set --docs or LW_DOCS_DIR)`);
  const def = JSON.parse(readFileSync(defPath, 'utf8'));
  const assets = listAssets(def);
  const mapFile = opts.mapFile ?? resolve('.asset-import/skill-icons.json');
  const skillMap = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : {};
  const palette = opts.palette ? parseGpl(readFileSync(opts.palette, 'utf8')) : null;
  const counts = { written: 0, unchanged: 0, skipped: 0, errors: 0 };
  const byKey = new Map(assets.map((a) => [`${a.group}/${a.id}`, a]));

  // Originals whose group or id is not in assets.json are errors.
  if (existsSync(srcDir)) {
    for (const group of readdirSync(srcDir, { withFileTypes: true })) {
      if (!group.isDirectory()) continue;
      for (const f of readdirSync(join(srcDir, group.name))) {
        if (!f.endsWith('.png')) continue;
        if (!byKey.has(`${group.name}/${f.slice(0, -4)}`)) {
          log(`error ${group.name}/${f}: group or id is not in assets.json`);
          counts.errors++;
        }
      }
    }
  }

  for (const a of assets) {
    a.anim = def.anim;
    const srcPath = join(srcDir, a.group, `${a.id}.png`);
    const outPath = a.hashed ? null : a.save;
    const label = `${a.group}/${a.id}`;
    if (!existsSync(srcPath)) {
      a.outPath = outPath ?? (skillMap[a.id] ? `icons/skills/${skillMap[a.id]}.png` : null);
      counts.skipped++;
      continue;
    }
    try {
      const raw = readFileSync(srcPath);
      if (raw.length === 0) {
        log(`skip  ${label}: original is an empty file`);
        counts.skipped++;
        a.outPath = outPath;
        continue;
      }
      const img0 = decodePng(raw);
      const plan = planResize([img0.width, img0.height], a.size);
      if (plan.kind === 'error') throw new Error(plan.error);
      for (const w of plan.warnings) log(`warn  ${label}: ${w}`);
      if (plan.kind === 'scale' && !plan.warnings.length) {
        log(
          `warn  ${label}: source ${img0.width}x${img0.height} differs from target ${a.size[0]}x${a.size[1]}; scaling with nearest`,
        );
      }
      let img = img0;
      if (!a.plain) {
        img = magentaToAlpha(img).img;
        if (plan.mid) img = resizeNearest(img, plan.mid[0], plan.mid[1]);
      }
      if (img.width !== a.size[0] || img.height !== a.size[1])
        img = resizeNearest(img, a.size[0], a.size[1]);
      if (!a.plain) {
        img = binarizeAlpha(img);
        if (palette) img = mapPalette(img, palette);
        const r = inspect(img, a.size);
        for (const p of r.problems) throw new Error(p);
        if (r.overColors)
          log(
            `warn  ${label}: ${r.colors} colours (> 32); pass --palette to map to the project palette`,
          );
      }
      const rel = a.hashed
        ? `icons/skills/${skillHash(skillMap, a.id, mapFile, !opts.dryRun && (mkdirSync(dirname(mapFile), { recursive: true }), true))}.png`
        : outPath;
      a.outPath = rel;
      const dest = join(outDir, rel);
      const bytes = a.plain ? readFileSync(srcPath) : encodePng(img);
      if (existsSync(dest) && readFileSync(dest).equals(bytes)) {
        counts.unchanged++;
        log(`same  ${label} -> ${rel}`);
      } else {
        if (!opts.dryRun) {
          mkdirSync(dirname(dest), { recursive: true });
          writeFileSync(dest, bytes);
        }
        counts.written++;
        log(`write ${label} ${img0.width}x${img0.height} -> ${a.size[0]}x${a.size[1]} ${rel}`);
      }
    } catch (e) {
      counts.errors++;
      log(`error ${label}: ${e.message}`);
    }
  }

  const hasPalette = existsSync(join(outDir, 'palette/living-world-32.gpl'));
  const manifest = buildManifest(assets, outDir, hasPalette);
  if (!opts.dryRun) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  }
  log(
    `done: ${counts.written} written, ${counts.unchanged} unchanged, ${counts.skipped} skipped (no original), ${counts.errors} errors`,
  );
  return { counts, errors: counts.errors, manifest };
}

function parseArgs(args) {
  const o = { docsDir: env.LW_DOCS_DIR ?? '../docs', outDir: 'public/assets', dryRun: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--docs') o.docsDir = args[++i];
    else if (a === '--out') o.outDir = args[++i];
    else if (a === '--palette') o.palette = args[++i];
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '-h' || a === '--help') o.help = true;
    else throw new Error(`unknown option: ${a}`);
  }
  return o;
}

const USAGE = `Usage: pnpm assets:import [--docs <dir>] [--out <dir>] [--palette <file.gpl>] [--dry-run]
  --docs     docs repository (default: $LW_DOCS_DIR or ../docs)
  --out      output folder (default: public/assets)
  --palette  GIMP palette to map colours to (no dithering); without it colours are left as they are
  --dry-run  report only, write nothing`;

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  try {
    const o = parseArgs(argv.slice(2));
    if (o.help) console.log(USAGE);
    else exit(runImport(o).errors ? 1 : 0);
  } catch (e) {
    console.error(`${e.message}\n${USAGE}`);
    exit(2);
  }
}
