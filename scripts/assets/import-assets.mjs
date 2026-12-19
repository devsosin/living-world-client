#!/usr/bin/env node
// Asset importer (CLT-82): docs originals -> public/assets + manifest.json. No dependencies.
// Rules: ../docs/design/prompts/README.md (원본 보관과 가져오기), ../docs/design/25-art-assets.md (후처리 순서).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { argv, env, exit } from 'node:process';
import { pathToFileURL } from 'node:url';
import { SCENE_GROUP, sceneDefOf, sceneManifest } from './import-scenes.mjs';
import { decodePng, encodeIndexedPng, encodePng } from './png.mjs';
import {
  binarizeAlpha,
  inspect,
  magentaToAlpha,
  mapPalette,
  parseGpl,
  planResize,
  boxResize,
  downscale,
  removeFlatBackground,
} from './process.mjs';

const SPRITE_GROUPS = [
  'monsters',
  'bosses',
  'characters',
  'characters_back',
  'weapons',
  'mercenaries',
];
/** Committed list {"group/id": path inside the pixel_art checkout}: the finished pixel_art files `--from` takes, one by one. */
const DEFAULT_PIXEL_ART_SOURCES = join(
  dirname(fileURLToPath(import.meta.url)),
  'pixel-art-sources.json',
);
const FPS = { idle: 6, move: 8, attack: 10, hit: 8, death: 6, cast: 10 };
const LOOP = new Set(['idle', 'move']);
/** Foot-centre row of a frame by frame size (design/25: 32 px frames stand on y=28; the 64 px bosses on y=61). */
const FEET_Y = { 32: 28, 64: 61 };
const DEFAULT_FX_FPS = 12;
/** Effects that read better slower than the default: a one-frame arrow would flash for 83 ms. */
const FX_FPS = { fx_arrow: 4 };

/** The `scenes` group when the docs checkout has it; an older checkout just lists no scenes here. */
function sceneDefIfAny(def) {
  try {
    return sceneDefOf(def);
  } catch {
    return null;
  }
}

/** Flattens assets.json into [{group,id,size,out,kind,...}] with the expected output size per file. */
export function listAssets(def) {
  const list = [];
  for (const [group, g] of Object.entries(def.groups)) {
    if (group === SCENE_GROUP) continue; // webp backgrounds: import-scenes.mjs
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
      } else if (g.kind === 'banner' || g.kind === 'battlefield') a.size = g.size;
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
      a.background = g.kind === 'battlefield';
      a.opaque = a.plain || a.background || g.kind === 'tile' || g.kind === 'banner';
      a.sub = e.sub;
      a.iconSize = g.size;
      list.push(a);
    }
  }
  return list;
}

const ATLAS_COLS = 16;
const GENERIC_SKILL = 'skill_generic';

/** Committed id -> hash table (the server catalog adopts it, SRV issue). */
export const DEFAULT_SKILL_ICONS = join(
  dirname(fileURLToPath(import.meta.url)),
  'skill-icons.json',
);

/** Originals saved under a name that is not the skill id yet (owner renames them; warn until then). */
const ORIGINAL_ALIASES = { 'skills/guard': 'skills/shield' };

/** Deterministic 12-hex icon hash of a skill id; new skills get the same value on every run. */
export function skillIconHash(id) {
  return createHash('sha256').update(`living-world/skill-icon/${id}`).digest('hex').slice(0, 12);
}

/** Looks up the hashed icon name of a skill; ids missing from the table get the deterministic hash and are reported. */
function skillHash(table, id, created) {
  if (table[id]) return table[id];
  const h = skillIconHash(id);
  if (!created.some(([i]) => i === id)) created.push([id, h]);
  return h;
}

/** Packs same-size frames (already sorted) into one atlas: 16 columns, no padding, rows top to bottom. */
export function packAtlas(frames, [fw, fh]) {
  const cols = ATLAS_COLS;
  const rows = Math.max(1, Math.ceil(frames.length / cols));
  const width = cols * fw;
  const height = rows * fh;
  const data = new Uint8Array(width * height * 4);
  const coords = {};
  frames.forEach((f, n) => {
    const x = (n % cols) * fw;
    const y = Math.floor(n / cols) * fh;
    coords[f.name] = [x, y];
    for (let row = 0; row < fh; row++) {
      data.set(f.img.data.subarray(row * fw * 4, (row + 1) * fw * 4), ((y + row) * width + x) * 4);
    }
  });
  return { img: { width, height, data }, coords, size: [width, height] };
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/** Rows of an overlay sheet with no visible pixel (the art did not draw them), by row index. */
function emptyOverlayRows(file, frame) {
  const img = decodePng(readFileSync(file));
  const empty = new Set();
  for (let row = 0; row < img.height / frame; row++) {
    let seen = false;
    for (let y = row * frame; y < (row + 1) * frame && !seen; y++)
      for (let x = 0; x < img.width && !seen; x++) seen = img.data[(y * img.width + x) * 4 + 3] > 0;
    if (!seen) empty.add(row);
  }
  return empty;
}

const omitted = (a, outDir) => emptyOverlayRows(join(outDir, a.outPath), a.frame);

/** Builds manifest.json content from the files that exist under outDir plus the packed icon atlases. */
export function buildManifest(assets, outDir, hasPalette, atlases = {}, sceneDef = null) {
  const m = { version: 1, scale: { art_px_per_map_unit: 16 } };
  if (hasPalette) m.palette = 'palette/living-world-32.gpl';
  m.sprites = Object.fromEntries(SPRITE_GROUPS.map((g) => [g, {}]));
  m.map = {};
  m.fx = {};
  m.icons = atlases;
  m.tiles = {};
  m.banners = {};
  m.battlefields = {};
  m.scenes = sceneDef ? sceneManifest(outDir, sceneDef) : {};
  m.fallbacks = {
    items: {
      consumable: 'item_generic_consumable',
      material: 'item_generic_material',
      weapon: 'item_generic_weapon',
      armor: 'item_generic_armor',
      accessory: 'item_generic_accessory',
    },
    skills: GENERIC_SKILL,
  };
  for (const a of assets) {
    if (!a.outPath || !existsSync(join(outDir, a.outPath))) continue;
    if (SPRITE_GROUPS.includes(a.group)) {
      m.sprites[a.group][a.id] = {
        src: a.outPath,
        frame: [a.frame, a.frame],
        anchor: [a.frame / 2, FEET_Y[a.frame] ?? (a.frame * 7) / 8],
        facing: 'right',
        // An overlay's undrawn rows (death, cast) are left out so the renderer falls back to its idle row
        // instead of drawing nothing.
        animations: Object.fromEntries(
          a.rows.flatMap((r, row) => {
            if (a.kind === 'overlay' && omitted(a, outDir).has(row)) return [];
            const o = { row, frames: a.anim[r].frames, fps: FPS[r], loop: LOOP.has(r) };
            if (r === 'death') o.hold_last = true;
            return [[r, o]];
          }),
        ),
      };
    } else if (a.kind === 'fx') {
      m.fx[a.id] = {
        src: a.outPath,
        frame: a.frame,
        frames: a.frames,
        fps: FX_FPS[a.id] ?? DEFAULT_FX_FPS,
      };
    } else if (a.plain) {
      m.map[a.id] = { src: a.outPath, size: a.size, bounds: [0, 0, 100, 100] };
    } else if (a.kind === 'tile') {
      (m.tiles[a.sub] ??= { size: a.size[0], ids: [] }).ids.push(a.id);
    } else if (a.kind === 'battlefield') {
      m.battlefields[a.id] = { src: a.outPath, size: a.size };
    } else if (a.kind === 'banner') {
      (m.banners.ids ??= []).push(a.id);
      m.banners.size = a.size;
    }
  }
  return m;
}

/**
 * Runs the import. opts: {docsDir, from?, fromList?, outDir, palette?, skillIcons?, dryRun?, log?, allowBox?, only?}
 * Outputs that only a box average could produce (no pixel grid found) are skipped with a warning unless `allowBox`.
 * `only` ('group/id' list) limits the run; a selected icon re-packs its whole group so the atlas stays complete.
 * Icon groups become one atlas PNG each; everything else stays a single file.
 * @returns {{counts:Record<string,number>, errors:number, manifest:object, createdHashes:Array<[string,string]>}}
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
  // skill id -> hash table: --skill-icons, else the committed scripts/assets/skill-icons.json.
  const tablePath = opts.skillIcons ?? DEFAULT_SKILL_ICONS;
  const table = existsSync(tablePath) ? JSON.parse(readFileSync(tablePath, 'utf8')) : {};
  const created = [];
  // pixel_art as a second source of originals: only the files the list names (never "whatever is newest").
  const fromDir = opts.from ? resolve(opts.from) : null;
  const fromList = fromDir
    ? JSON.parse(readFileSync(opts.fromList ?? DEFAULT_PIXEL_ART_SOURCES, 'utf8'))
    : {};
  const fromUsed = {};
  // Default: the project palette under outDir (design/25); `noPalette` skips it, `palette` overrides the path.
  const palettePath =
    opts.palette ?? (opts.noPalette ? null : join(outDir, 'palette/living-world-32.gpl'));
  const palette =
    palettePath && existsSync(palettePath) ? parseGpl(readFileSync(palettePath, 'utf8')) : null;
  if (opts.palette && !palette) throw new Error(`palette not found: ${opts.palette}`);
  const counts = { written: 0, unchanged: 0, skipped: 0, skippedBox: 0, errors: 0 };
  const only = opts.only?.length ? new Set(opts.only) : null;
  if (only) {
    for (const k of only)
      if (!assets.some((a) => `${a.group}/${a.id}` === k))
        throw new Error(`--only: unknown asset ${k}`);
  }
  const onlyGroups = new Set(
    assets
      .filter((a) => only?.has(`${a.group}/${a.id}`) && a.kind === 'icon' && !a.plain)
      .map((a) => a.group),
  );
  const skip = new Set(opts.skip ?? []);
  const byKey = new Map(assets.map((a) => [`${a.group}/${a.id}`, a]));
  const packs = {}; // group -> [{name, img}]
  const frameSize = {};

  // Originals whose group or id is not in assets.json are errors.
  if (existsSync(srcDir)) {
    for (const group of readdirSync(srcDir, { withFileTypes: true })) {
      if (!group.isDirectory() || group.name === SCENE_GROUP) continue;
      for (const f of readdirSync(join(srcDir, group.name))) {
        if (!f.endsWith('.png')) continue;
        const key = `${group.name}/${f.slice(0, -4)}`;
        if (Object.values(ORIGINAL_ALIASES).includes(key)) continue;
        if (!byKey.has(key)) {
          log(`error ${group.name}/${f}: group or id is not in assets.json`);
          counts.errors++;
        }
      }
    }
  }

  const write = (rel, bytes, label, note) => {
    const dest = join(outDir, rel);
    if (existsSync(dest) && readFileSync(dest).equals(bytes)) {
      counts.unchanged++;
      log(`same  ${label} -> ${rel}`);
    } else {
      if (!opts.dryRun) {
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, bytes);
      }
      counts.written++;
      log(`write ${label} ${note} -> ${rel}`);
    }
  };

  for (const a of assets) {
    a.anim = def.anim;
    const atlased = a.kind === 'icon' && !a.plain;
    const label = `${a.group}/${a.id}`;
    let srcPath = join(srcDir, a.group, `${a.id}.png`);
    const alias = ORIGINAL_ALIASES[label];
    if (alias && !existsSync(srcPath) && existsSync(join(srcDir, `${alias}.png`))) {
      srcPath = join(srcDir, `${alias}.png`);
      log(`warn  ${label}: using ${alias}.png (rename the original to ${a.id}.png)`);
    }
    const listed = fromDir ? fromList[label] : undefined;
    if (listed) {
      const p = join(fromDir, listed);
      if (!existsSync(p))
        throw new Error(`--from: ${label} is listed as ${listed} but ${p} does not exist`);
      srcPath = p;
      fromUsed[label] = listed;
    }
    a.outPath = atlased ? null : a.save;
    if (only && !only.has(label) && !(atlased && onlyGroups.has(a.group))) continue;
    if (skip.has(label)) {
      log(`skip  ${label}: listed in --skip (original must be regenerated)`);
      counts.skipped++;
      continue;
    }
    if (!existsSync(srcPath)) {
      counts.skipped++;
      continue;
    }
    try {
      const raw = readFileSync(srcPath);
      if (raw.length === 0) {
        log(`skip  ${label}: original is an empty file`);
        counts.skipped++;
        continue;
      }
      const img0 = decodePng(raw);
      if (a.plain && (img0.width < a.size[0] || img0.height < a.size[1])) {
        // Painted cover smaller than the spec: keep it as is (no upscaling, no palette); the manifest records the real size.
        if (img0.width * a.size[1] !== img0.height * a.size[0])
          throw new Error(
            `cover ${img0.width}x${img0.height} does not have the aspect of ${a.size.join('x')}`,
          );
        a.size = [img0.width, img0.height];
        log(
          `warn  ${label}: original ${img0.width}x${img0.height} is smaller than the spec; kept as is (not upscaled)`,
        );
        write(a.outPath, raw, label, `${img0.width}x${img0.height} (as is)`);
        continue;
      }
      const plan = planResize([img0.width, img0.height], a.size);
      if (plan.kind === 'error') throw new Error(plan.error);
      let img = img0;
      let method = 'as is';
      if (a.plain) {
        if (plan.kind === 'scale') {
          img = boxResize(img0, a.size[0], a.size[1]);
          method = 'box';
        }
        write(
          a.outPath,
          plan.kind === 'scale' ? encodePng(img) : raw,
          label,
          `${img0.width}x${img0.height} -> ${a.size[0]}x${a.size[1]} (${method})`,
        );
        continue;
      }
      if (!a.opaque) {
        img = magentaToAlpha(img).img;
        if (plan.kind === 'scale') img = removeFlatBackground(img).img;
      }
      if (plan.kind === 'scale') {
        const r = downscale(img, a.size, atlased ? 'icon' : 'sheet');
        if (r.warn) log(`warn  ${label}: ${r.warn}`);
        if (r.method === 'box' && !opts.allowBox) {
          log(
            `skip  ${label}: box average only (no pixel grid); not written (use --allow-box to force)`,
          );
          counts.skippedBox++;
          continue;
        }
        img = r.img;
        method = r.method;
      }
      img = binarizeAlpha(img);
      // Backgrounds keep the colours the owner painted: the originals are already within 32 colours and the
      // project palette would flatten the ground into 5-11 colours (compared in CLT-90).
      if (palette && !a.background) img = mapPalette(img, palette);
      const r = inspect(img, a.size);
      for (const p of r.problems) throw new Error(p);
      if (r.overColors)
        log(
          `warn  ${label}: ${r.colors} colours (> 32); the project palette is missing or skipped (--no-palette)`,
        );
      const note = `${img0.width}x${img0.height} -> ${a.size[0]}x${a.size[1]} (${method})`;
      if (atlased) {
        const name = a.hashed ? skillHash(table, a.id, created) : a.id;
        (packs[a.group] ??= []).push({ name, img });
        frameSize[a.group] = a.size;
        log(`pack  ${label} ${note}`);
      } else
        write(a.outPath, (a.background && encodeIndexedPng(img)) || encodePng(img), label, note);
    } catch (e) {
      counts.errors++;
      log(`error ${label}: ${e.message}`);
    }
  }

  // One atlas per icon group. skill_generic (a fixed name) goes last; every other frame is sorted by name.
  // For skills the name is the hash, so the order carries no skill id.
  // With --only, groups that were not re-packed keep their manifest entry.
  const atlases =
    only && existsSync(join(outDir, 'manifest.json'))
      ? Object.fromEntries(
          Object.entries(
            JSON.parse(readFileSync(join(outDir, 'manifest.json'), 'utf8')).icons ?? {},
          ).filter(([g]) => !onlyGroups.has(g)),
        )
      : {};
  for (const group of Object.keys(packs).sort()) {
    const frames = packs[group].sort(byName);
    const generic = frames.findIndex((f) => f.name === GENERIC_SKILL);
    if (generic >= 0) frames.push(...frames.splice(generic, 1));
    const atlas = packAtlas(frames, frameSize[group]);
    const rel = `icons/${group}.png`;
    write(
      rel,
      encodePng(atlas.img),
      `${group} atlas`,
      `${frames.length} frames ${atlas.size[0]}x${atlas.size[1]}`,
    );
    atlases[group] = {
      atlas: rel,
      atlas_size: atlas.size,
      frame: frameSize[group],
      frames: atlas.coords,
      ...(group === 'skills' ? { hashed: true } : {}),
    };
  }

  if (created.length) {
    log(
      'skill ids missing from the icon table (add them to scripts/assets/skill-icons.json and the server catalog; a hash never changes):',
    );
    for (const [id, h] of created) log(`  ${id} -> ${h}`);
  }
  const hasPalette = existsSync(join(outDir, 'palette/living-world-32.gpl'));
  const manifest = buildManifest(assets, outDir, hasPalette, atlases, sceneDefIfAny(def));
  if (!opts.dryRun) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  }
  for (const [k, v] of Object.entries(fromUsed)) log(`source ${k} <- pixel_art/${v}`);
  for (const k of Object.keys(fromList))
    if (!byKey.has(k)) throw new Error(`--from list: unknown asset ${k}`);
  log(
    `done: ${counts.written} written, ${counts.unchanged} unchanged, ${counts.skipped} skipped (no original), ${counts.skippedBox} skipped (box only), ${counts.errors} errors`,
  );
  return { counts, errors: counts.errors, manifest, createdHashes: created };
}

function parseArgs(args) {
  const o = { docsDir: env.LW_DOCS_DIR ?? '../docs', outDir: 'public/assets', dryRun: false };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--docs') o.docsDir = args[++i];
    else if (a === '--from') o.from = args[++i];
    else if (a === '--from-list') o.fromList = args[++i];
    else if (a === '--out') o.outDir = args[++i];
    else if (a === '--palette') o.palette = args[++i];
    else if (a === '--no-palette') o.noPalette = true;
    else if (a === '--skill-icons') o.skillIcons = args[++i];
    else if (a === '--only')
      o.only = args[++i]
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else if (a === '--skip')
      o.skip = args[++i]
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else if (a === '--allow-box') o.allowBox = true;
    else if (a === '--dry-run') o.dryRun = true;
    else if (a === '-h' || a === '--help') o.help = true;
    else throw new Error(`unknown option: ${a}`);
  }
  return o;
}

const USAGE = `Usage: pnpm assets:import [--docs <dir>] [--out <dir>] [--from <pixel_art dir>] [--from-list <file.json>] [--palette <file.gpl>] [--no-palette] [--skill-icons <file.json>] [--only <group/id,...>] [--skip <group/id,...>] [--allow-box] [--dry-run]
  --docs     docs repository (default: $LW_DOCS_DIR or ../docs)
  --from     pixel_art checkout: assets listed in --from-list come from its finished drafts instead of docs originals (default list: scripts/assets/pixel-art-sources.json)
  --from-list  {"group/id": path inside the pixel_art checkout}, explicit per asset
  --out      output folder (default: public/assets)
  --palette  GIMP palette to map colours to (no dithering); default: <out>/palette/living-world-32.gpl
  --no-palette  leave colours as they are
  --skill-icons  server table {skill id: icon hash} (read only); default: scripts/assets/skill-icons.json; ids missing from it get a deterministic hash and are printed
  --only     process only these assets (icons re-pack their whole group)
  --skip     leave these assets out (e.g. originals that must be regenerated)
  --allow-box  also write outputs made by box averaging (blurry; default: skip with a warning)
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
