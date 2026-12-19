/** One icon atlas (design/25 "아이콘 아틀라스"): equal-size frames addressed by pixel coordinates. */
export interface IconAtlas {
  /** Path under `/assets/`. */
  atlas: string;
  atlas_size: [number, number];
  frame: [number, number];
  /** Frame name -> `[x, y]` pixel coordinates. The keys are the list of existing assets. */
  frames: Record<string, [number, number]>;
  /** Skills only: frame names are server-sent hashes, never skill ids. */
  hashed?: boolean;
}

/** One animation row of a unit sheet. Rows are `idle` `move` `attack` `hit` `death` (design/25). */
export interface AnimationDef {
  row: number;
  frames: number;
  fps: number;
  loop: boolean;
  /** Stay on the last frame when a non-looping animation ends (death). */
  holdLast?: boolean;
}

/** Unit sprite sheet: `frame`-sized cells, one animation per row, drawn facing `facing`. */
export interface SpriteSheet {
  /** Path under `/assets/`. */
  src: string;
  frame: [number, number];
  /** Pixel inside a frame that sits on the unit position (feet, centre). */
  anchor: [number, number];
  facing: 'left' | 'right';
  animations: Record<string, AnimationDef>;
}

/** Effect sheet: `frames` cells of `frame` size in one row, played once. */
export interface FxSheet {
  src: string;
  frame: [number, number];
  frames: number;
  fps: number;
}

/** Painted cover image of the whole map: `bounds` [x0, y0, x1, y1] in map units. */
export interface MapCover {
  /** Path under `/assets/`. */
  src: string;
  size: [number, number];
  bounds: [number, number, number, number];
}

/** Painted battle-field background (design/25 "전투 필드 배경"): one opaque image covering the whole field. */
export interface BattlefieldImage {
  /** Path under `/assets/`. */
  src: string;
  size: [number, number];
}

/** Painted third-person scene background (design/25 장면 배경): 16:9, id `scene_<terrain|kingdom_outskirts>_<nn>`. */
export interface SceneImage {
  /** Path under `/assets/`. */
  src: string;
  size: [number, number];
}

export interface AssetManifest {
  version: number;
  icons: Record<string, IconAtlas>;
  /** Unit sheets by group (`monsters`, `bosses`, `characters`, `mercenaries`) then id. */
  sprites?: Record<string, Record<string, SpriteSheet>>;
  fx?: Record<string, FxSheet>;
  /** Map covers by id (`world_base`). */
  map?: Record<string, MapCover>;
  /** Battle backgrounds by `setting.terrain` key. */
  battlefields?: Record<string, BattlefieldImage>;
  /** Result and place banners (`banners/<id>.png`, all the same size): the ids that exist. */
  banners?: { ids: string[]; size: [number, number] };
  /** Scene backgrounds by id (`scene_terrain_forest_01`); the nearby tab and the travel view pick one per terrain. */
  scenes?: Record<string, SceneImage>;
  /** Art pixels per battle-map unit (design/25 `scale`). */
  artPxPerUnit?: number;
}

export interface IconFrame {
  /** Path under `/assets/`. */
  atlas: string;
  atlasSize: [number, number];
  frame: [number, number];
  x: number;
  y: number;
}

/** Frame of `name` in icon group `group`, or null when there is no such asset (caller falls back). */
export function iconFrame(
  manifest: AssetManifest | null | undefined,
  group: string,
  name: string | undefined,
): IconFrame | null {
  const atlas = manifest?.icons[group];
  const at = name === undefined ? undefined : atlas?.frames[name];
  if (!atlas || !at) return null;
  return {
    atlas: atlas.atlas,
    atlasSize: atlas.atlas_size,
    frame: atlas.frame,
    x: at[0],
    y: at[1],
  };
}

const isPair = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n >= 0);

const isSize = (v: unknown): v is [number, number] =>
  Array.isArray(v) && v.length === 2 && v.every((n) => Number.isInteger(n) && n > 0);
const num = (v: unknown, min: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min;

function parseSheet(v: unknown): SpriteSheet | null {
  const r = v as Partial<Record<keyof SpriteSheet, unknown>> | null;
  if (!r || typeof r.src !== 'string' || !isSize(r.frame) || !isPair(r.anchor)) return null;
  if (typeof r.animations !== 'object' || r.animations === null) return null;
  const animations: Record<string, AnimationDef> = {};
  for (const [name, a] of Object.entries(r.animations)) {
    const d = a as Record<string, unknown> | null;
    if (!d || !Number.isInteger(d.row) || (d.row as number) < 0) continue;
    if (!Number.isInteger(d.frames) || (d.frames as number) < 1 || !num(d.fps, 0.1)) continue;
    animations[name] = {
      row: d.row as number,
      frames: d.frames as number,
      fps: d.fps as number,
      loop: d.loop === true,
      ...(d.hold_last === true ? { holdLast: true } : {}),
    };
  }
  return {
    src: r.src,
    frame: r.frame,
    anchor: r.anchor,
    facing: r.facing === 'left' ? 'left' : 'right',
    animations,
  };
}

function parseFx(v: unknown): FxSheet | null {
  const r = v as Record<string, unknown> | null;
  if (!r || typeof r.src !== 'string' || !isSize(r.frame)) return null;
  if (!Number.isInteger(r.frames) || (r.frames as number) < 1 || !num(r.fps, 0.1)) return null;
  return { src: r.src, frame: r.frame, frames: r.frames as number, fps: r.fps as number };
}

/** Lenient decode of `manifest.json`: keeps only well-formed icon atlases, drops anything else. */
export function parseManifest(raw: unknown): AssetManifest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as { version?: unknown; icons?: unknown };
  if (typeof r.version !== 'number') return null;
  const icons: Record<string, IconAtlas> = {};
  for (const [group, a] of Object.entries((r.icons ?? {}) as Record<string, unknown>)) {
    const v = a as Partial<IconAtlas> | null;
    if (!v || typeof v.atlas !== 'string' || !isPair(v.atlas_size) || !isPair(v.frame)) continue;
    if (typeof v.frames !== 'object' || v.frames === null) continue;
    const frames: Record<string, [number, number]> = {};
    for (const [name, xy] of Object.entries(v.frames)) if (isPair(xy)) frames[name] = xy;
    icons[group] = { atlas: v.atlas, atlas_size: v.atlas_size, frame: v.frame, frames };
    if (v.hashed) icons[group].hashed = true;
  }
  const out: AssetManifest = { version: r.version, icons };
  const full = raw as {
    sprites?: unknown;
    fx?: unknown;
    scale?: { art_px_per_map_unit?: unknown };
  };
  if (typeof full.sprites === 'object' && full.sprites !== null) {
    out.sprites = {};
    for (const [group, byId] of Object.entries(full.sprites)) {
      if (typeof byId !== 'object' || byId === null) continue;
      const sheets: Record<string, SpriteSheet> = {};
      for (const [id, v] of Object.entries(byId)) {
        const sheet = parseSheet(v);
        if (sheet) sheets[id] = sheet;
      }
      out.sprites[group] = sheets;
    }
  }
  if (typeof full.fx === 'object' && full.fx !== null) {
    out.fx = {};
    for (const [id, v] of Object.entries(full.fx)) {
      const fx = parseFx(v);
      if (fx) out.fx[id] = fx;
    }
  }
  const maps = (raw as { map?: unknown }).map;
  if (typeof maps === 'object' && maps !== null) {
    out.map = {};
    for (const [id, v] of Object.entries(maps)) {
      const c = v as Partial<MapCover> | null;
      const b = c?.bounds;
      if (
        c &&
        typeof c.src === 'string' &&
        isSize(c.size) &&
        Array.isArray(b) &&
        b.length === 4 &&
        b.every((n) => typeof n === 'number' && Number.isFinite(n)) &&
        b[2] > b[0] &&
        b[3] > b[1]
      )
        out.map[id] = { src: c.src, size: c.size, bounds: b as MapCover['bounds'] };
    }
  }
  const fields = (raw as { battlefields?: unknown }).battlefields;
  if (typeof fields === 'object' && fields !== null) {
    out.battlefields = {};
    for (const [id, v] of Object.entries(fields)) {
      const f = v as Partial<BattlefieldImage> | null;
      if (f && typeof f.src === 'string' && isSize(f.size))
        out.battlefields[id] = { src: f.src, size: f.size };
    }
  }
  const banners = (raw as { banners?: Partial<{ ids: unknown; size: unknown }> }).banners;
  if (banners && Array.isArray(banners.ids) && isSize(banners.size))
    out.banners = {
      ids: banners.ids.filter((i): i is string => typeof i === 'string'),
      size: banners.size,
    };
  const scenes = (raw as { scenes?: unknown }).scenes;
  if (typeof scenes === 'object' && scenes !== null) {
    out.scenes = {};
    for (const [id, v] of Object.entries(scenes)) {
      const f = v as Partial<SceneImage> | null;
      if (f && typeof f.src === 'string' && isSize(f.size))
        out.scenes[id] = { src: f.src, size: f.size };
    }
  }
  if (num(full.scale?.art_px_per_map_unit, 1)) out.artPxPerUnit = full.scale.art_px_per_map_unit;
  return out;
}

/** Sprite sheet of a species by server id: `monsters` first, then `bosses` (design/25). Null = no art, draw a fallback. */
export function speciesSheet(
  manifest: AssetManifest | null | undefined,
  id: string,
): SpriteSheet | null {
  return manifest?.sprites?.monsters?.[id] ?? manifest?.sprites?.bosses?.[id] ?? null;
}

/** Banner image by id (`war_victory`), or null (no manifest, unknown id): the caller shows text only. */
export function bannerOf(
  manifest: AssetManifest | null | undefined,
  id: string,
): { src: string; size: [number, number] } | null {
  return manifest?.banners?.ids.includes(id)
    ? { src: `banners/${id}.png`, size: manifest.banners.size }
    : null;
}

/** Scene background by id, or null (no manifest, unknown id): the caller paints a flat colour instead. */
export function sceneOf(
  manifest: AssetManifest | null | undefined,
  id: string | undefined,
): SceneImage | null {
  return id && manifest?.scenes && Object.hasOwn(manifest.scenes, id) ? manifest.scenes[id]! : null;
}
