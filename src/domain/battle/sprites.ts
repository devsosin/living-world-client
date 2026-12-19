import type { AnimationDef, AssetManifest, FxSheet, SpriteSheet } from '../assets';
import type { UnitAppearance, UnitState } from './types';

/**
 * Picking sprite frames for the battle field (design/25). Pure: given what the server confirmed
 * (unit state, events) and the time on the tick timeline it returns which cell to draw; it never
 * decides an outcome. A unit without a sheet gets `null` and the renderer keeps the glyph.
 */

/** Rows a sheet can have. Missing rows fall back (`attack` -> `idle`, `move` -> `idle`, ...). */
export type AnimName = 'idle' | 'move' | 'attack' | 'hit' | 'death';

/** Art pixels per map unit when the manifest does not say (design/25 `scale`). */
export const DEFAULT_ART_PX_PER_UNIT = 16;

/** Unit-side timing the field view hands to the renderer (renderer-neutral, no manifest). */
export interface UnitAnimation {
  /** Server state of the unit. */
  state: UnitState;
  /** Ms on the tick timeline since the unit entered this state; `Infinity` = already long ago. */
  sinceMs: number;
  /** Ms since the unit was last hit (damage > 0); undefined when not recently. */
  hitSinceMs?: number;
}

/** Which sheet draws a unit: species first (monsters, then bosses), then mercenary, then the job body (class id), then the adventurer. */
export function findUnitSheet(
  manifest: AssetManifest | null | undefined,
  appearance: UnitAppearance | undefined,
  isPlayer: boolean,
): SpriteSheet | null {
  const sprites = manifest?.sprites;
  if (!sprites) return null;
  const species = appearance?.species;
  if (species) return sprites.monsters?.[species] ?? sprites.bosses?.[species] ?? null;
  if (appearance?.mercenary && appearance.job) return sprites.mercenaries?.[appearance.job] ?? null;
  if (isPlayer || appearance?.job) {
    const bodies = sprites.characters;
    // A class without its own body yet (or an unknown job) keeps the adventurer body.
    return (appearance?.job && bodies?.[appearance.job]) || (bodies?.adventurer ?? null);
  }
  return null;
}

/**
 * The weapon overlay sheet drawn over a player body (design/25 무기 오버레이): only for a unit
 * the server describes with a `weapon_type` and that is drawn from a character sheet (no species,
 * no mercenary), and only when the manifest has a sheet for that weapon. Otherwise `null`.
 */
export function findWeaponSheet(
  manifest: AssetManifest | null | undefined,
  appearance: UnitAppearance | undefined,
): SpriteSheet | null {
  const type = appearance?.weapon_type;
  if (!type || appearance?.species || appearance?.mercenary) return null;
  return manifest?.sprites?.weapons?.[type] ?? null;
}

/** The row for `name`, with the design/25 fallbacks; null when the sheet has no idle row either. */
export function animationDef(sheet: SpriteSheet, name: AnimName): AnimationDef | null {
  const a = sheet.animations;
  if (name === 'death') return a.death ?? a.idle ?? null;
  return a[name] ?? a.idle ?? null;
}

const durationMs = (d: AnimationDef) => (d.frames / d.fps) * 1000;

/** Base animation of a server state. */
export function stateAnim(state: UnitState): AnimName {
  if (state === 'defeated') return 'death';
  if (state === 'attacking' || state === 'casting') return 'attack';
  if (state === 'moving' || state === 'fleeing') return 'move';
  return 'idle';
}

/** Cell of `def` at `elapsedMs`; null when a non-looping animation is over and does not hold. */
export function animationFrame(def: AnimationDef, elapsedMs: number): number | null {
  const n = Math.floor((Math.max(0, elapsedMs) / 1000) * def.fps);
  if (def.loop) return Number.isFinite(n) ? n % def.frames : 0;
  if (n < def.frames) return n;
  return def.holdLast ? def.frames - 1 : null;
}

export interface SpriteCell {
  name: AnimName;
  /** Column and row of the frame in the sheet. */
  col: number;
  row: number;
}

/**
 * The cell to draw for a unit now: a recent hit plays `hit` over everything but death; otherwise
 * the state's animation, falling back to looping idle once a one-shot attack has finished.
 */
export function pickCell(sheet: SpriteSheet, anim: UnitAnimation): SpriteCell | null {
  const dead = anim.state === 'defeated';
  const hit = animationDef(sheet, 'hit');
  if (!dead && hit && sheet.animations.hit && anim.hitSinceMs !== undefined) {
    const col = anim.hitSinceMs < durationMs(hit) ? animationFrame(hit, anim.hitSinceMs) : null;
    if (col !== null) return { name: 'hit', col, row: hit.row };
  }
  const wanted = stateAnim(anim.state);
  const def = animationDef(sheet, wanted);
  if (!def) return null;
  const name = def === sheet.animations[wanted] ? wanted : 'idle'; // a fallback row is idle
  const col = animationFrame(def, anim.sinceMs);
  if (col !== null) return { name, col, row: def.row };
  const idle = sheet.animations.idle;
  if (!idle) return null;
  return { name: 'idle', col: animationFrame(idle, anim.sinceMs) ?? 0, row: idle.row };
}

/**
 * The cell of a weapon overlay. Like `pickCell`, but a fallen unit gets no weapon when the overlay has no
 * `death` row (a weapon must not float over the body); any other missing row falls back to idle.
 */
export function pickOverlayCell(overlay: SpriteSheet, anim: UnitAnimation): SpriteCell | null {
  if (anim.state === 'defeated' && !overlay.animations.death) return null;
  return pickCell(overlay, anim);
}

/** Pixel size of the whole sheet image: widest row by number of rows. */
export function sheetSize(sheet: SpriteSheet): [number, number] {
  const defs = Object.values(sheet.animations);
  const cols = Math.max(1, ...defs.map((d) => d.frames));
  const rows = Math.max(1, ...defs.map((d) => d.row + 1));
  return [cols * sheet.frame[0], rows * sheet.frame[1]];
}

export const fxSheetSize = (fx: FxSheet): [number, number] => [
  fx.frame[0] * fx.frames,
  fx.frame[1],
];

/** Frame of an effect `elapsedMs` after it started, or null once it has played through. */
export function fxFrame(fx: FxSheet, elapsedMs: number): number | null {
  if (elapsedMs < 0) return null;
  const n = Math.floor((elapsedMs / 1000) * fx.fps);
  return n < fx.frames ? n : null;
}

/**
 * Whole-number zoom of the art on screen. `pxPerUnit` is the screen pixels per map unit; one art
 * pixel is `pxPerUnit / artPxPerUnit` screen pixels, rounded and never below 1 so the pixels stay
 * square and crisp (on a phone the sprite is then larger than its nominal size). 0 = not measured.
 */
export function integerZoom(pxPerUnit: number, artPxPerUnit = DEFAULT_ART_PX_PER_UNIT): number {
  if (!(pxPerUnit > 0)) return 1;
  return Math.max(1, Math.round(pxPerUnit / artPxPerUnit));
}

/** The back-view sheet of a job (`characters_back/<job>_back`, third-person scenes), else the adventurer's; null = no back art. */
export function findBackSheet(
  manifest: AssetManifest | null | undefined,
  job: string | undefined,
): SpriteSheet | null {
  const back = manifest?.sprites?.characters_back;
  return (job && back?.[`${job}_back`]) || (back?.adventurer_back ?? null);
}
