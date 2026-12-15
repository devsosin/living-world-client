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

export interface AssetManifest {
  version: number;
  icons: Record<string, IconAtlas>;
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
  return { version: r.version, icons };
}
