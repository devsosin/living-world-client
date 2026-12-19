import type { AssetManifest, SpriteSheet } from '../assets';
import { parseManifest } from '../assets';
import {
  animationFrame,
  findBackSheet,
  findUnitSheet,
  findWeaponSheet,
  fxFrame,
  integerZoom,
  pickCell,
  pickOverlayCell,
  sheetSize,
  stateAnim,
} from './sprites';

const sheet: SpriteSheet = {
  src: 'sprites/monsters/forest_boar.png',
  frame: [32, 32],
  anchor: [16, 28],
  facing: 'right',
  animations: {
    idle: { row: 0, frames: 4, fps: 6, loop: true },
    move: { row: 1, frames: 4, fps: 8, loop: true },
    attack: { row: 2, frames: 4, fps: 10, loop: false },
    hit: { row: 3, frames: 2, fps: 8, loop: false },
    death: { row: 4, frames: 4, fps: 6, loop: false, holdLast: true },
  },
};
const manifest: AssetManifest = {
  version: 1,
  icons: {},
  sprites: { monsters: { forest_boar: sheet }, characters: { adventurer: sheet } },
};

describe('findUnitSheet', () => {
  it('finds monsters by species and the adventurer for the player, else null (glyph)', () => {
    expect(findUnitSheet(manifest, { species: 'forest_boar' }, false)).toBe(sheet);
    expect(findUnitSheet(manifest, { species: 'unknown_beast' }, false)).toBeNull();
    expect(findUnitSheet(manifest, undefined, true)).toBe(sheet);
    expect(findUnitSheet(manifest, undefined, false)).toBeNull();
    expect(findUnitSheet(null, { species: 'forest_boar' }, false)).toBeNull();
  });
});

describe('findUnitSheet job bodies', () => {
  const mage: SpriteSheet = { ...sheet, src: 'sprites/characters/mage.png' };
  const merc: SpriteSheet = { ...sheet, src: 'sprites/mercenaries/raider.png' };
  const m: AssetManifest = {
    ...manifest,
    sprites: {
      ...manifest.sprites,
      characters: { adventurer: sheet, mage },
      mercenaries: { raider: merc },
    },
  };
  it('picks the body of the class id and falls back to the adventurer', () => {
    expect(findUnitSheet(m, { job: 'mage' }, true)).toBe(mage);
    expect(findUnitSheet(m, { job: 'ranger' }, true)).toBe(sheet);
    expect(findUnitSheet(m, { job: 'mage' }, false)).toBe(mage);
    expect(findUnitSheet(manifest, { job: 'mage' }, true)).toBe(sheet);
  });
  it('picks a mercenary sheet by unit id, none when the sheet is missing', () => {
    expect(findUnitSheet(m, { mercenary: true, job: 'raider' }, false)).toBe(merc);
    expect(findUnitSheet(m, { mercenary: true, job: 'skirmisher' }, false)).toBeNull();
  });
});

describe('findBackSheet', () => {
  const adv: SpriteSheet = { ...sheet, src: 'sprites/characters_back/adventurer_back.png' };
  const mage: SpriteSheet = { ...sheet, src: 'sprites/characters_back/mage_back.png' };
  const m: AssetManifest = {
    ...manifest,
    sprites: { ...manifest.sprites, characters_back: { adventurer_back: adv, mage_back: mage } },
  };
  it('picks the back sheet of the job, else the adventurer, else null', () => {
    expect(findBackSheet(m, 'mage')).toBe(mage);
    expect(findBackSheet(m, 'sentinel')).toBe(adv);
    expect(findBackSheet(m, undefined)).toBe(adv);
    expect(findBackSheet(manifest, 'mage')).toBeNull();
  });
});

describe('overlay rows it does not draw', () => {
  const overlay: SpriteSheet = {
    ...sheet,
    animations: { idle: sheet.animations.idle!, attack: sheet.animations.attack! },
  };
  it('hides the weapon of a fallen unit when the overlay has no death row', () => {
    expect(pickOverlayCell(overlay, { state: 'defeated', sinceMs: 5000 })).toBeNull();
    expect(pickOverlayCell(sheet, { state: 'defeated', sinceMs: 5000 })).toMatchObject({
      name: 'death',
    });
  });
  it('falls back to idle for other missing rows (cast, hit, move)', () => {
    expect(pickOverlayCell(overlay, { state: 'idle', sinceMs: 0, hitSinceMs: 10 })).toMatchObject({
      name: 'idle',
    });
    expect(pickOverlayCell(overlay, { state: 'moving', sinceMs: 0 })).toMatchObject({
      name: 'idle',
    });
    expect(pickOverlayCell(overlay, { state: 'casting', sinceMs: 0 })).toMatchObject({
      name: 'attack',
    });
  });
});

describe('findWeaponSheet', () => {
  const dagger: SpriteSheet = { ...sheet, src: 'sprites/weapons/dagger.png' };
  const m: AssetManifest = { ...manifest, sprites: { ...manifest.sprites, weapons: { dagger } } };
  it('finds the overlay of a player weapon only', () => {
    expect(findWeaponSheet(m, { job: 'adventurer', weapon_type: 'dagger' })).toBe(dagger);
    expect(findWeaponSheet(m, { job: 'adventurer', weapon_type: 'bow' })).toBeNull();
    expect(findWeaponSheet(m, { job: 'adventurer' })).toBeNull();
    expect(findWeaponSheet(m, { species: 'forest_boar', weapon_type: 'dagger' })).toBeNull();
    expect(
      findWeaponSheet(m, { mercenary: true, job: 'warrior', weapon_type: 'dagger' }),
    ).toBeNull();
    expect(findWeaponSheet(manifest, { weapon_type: 'dagger' })).toBeNull();
  });
});

describe('animation frames', () => {
  it('loops idle and move, plays one-shots once and holds only when asked', () => {
    expect(animationFrame(sheet.animations.idle!, 0)).toBe(0);
    expect(animationFrame(sheet.animations.idle!, 1000)).toBe(2); // 6 fps: frame 6 -> 6 % 4
    expect(animationFrame(sheet.animations.attack!, 150)).toBe(1);
    expect(animationFrame(sheet.animations.attack!, 400)).toBeNull(); // 4 frames at 10 fps = 400 ms
    expect(animationFrame(sheet.animations.death!, 99999)).toBe(3);
    expect(animationFrame(sheet.animations.death!, Infinity)).toBe(3);
  });
  it('maps server states to rows', () => {
    expect(
      ['idle', 'moving', 'attacking', 'casting', 'defeated', 'fleeing'].map((s) =>
        stateAnim(s as never),
      ),
    ).toEqual(['idle', 'move', 'attack', 'attack', 'death', 'move']);
  });
  it('sizes the sheet from its rows (cols x rows of frames)', () =>
    expect(sheetSize(sheet)).toEqual([128, 160]));
});

describe('pickCell', () => {
  it('uses the row of the state', () => {
    expect(pickCell(sheet, { state: 'moving', sinceMs: 0 })).toEqual({
      name: 'move',
      col: 0,
      row: 1,
    });
    expect(pickCell(sheet, { state: 'attacking', sinceMs: 120 })).toEqual({
      name: 'attack',
      col: 1,
      row: 2,
    });
  });
  it('returns to idle when a one-shot attack is over, and holds the last death frame', () => {
    expect(pickCell(sheet, { state: 'attacking', sinceMs: 1000 })?.name).toBe('idle');
    expect(pickCell(sheet, { state: 'defeated', sinceMs: Infinity })).toEqual({
      name: 'death',
      col: 3,
      row: 4,
    });
  });
  it('plays hit over the state while it lasts, but never over death', () => {
    expect(pickCell(sheet, { state: 'idle', sinceMs: 0, hitSinceMs: 130 })).toEqual({
      name: 'hit',
      col: 1,
      row: 3,
    });
    expect(pickCell(sheet, { state: 'idle', sinceMs: 0, hitSinceMs: 300 })?.name).toBe('idle'); // 2 frames at 8 fps = 250 ms
    expect(pickCell(sheet, { state: 'defeated', sinceMs: 0, hitSinceMs: 10 })?.name).toBe('death');
  });
  it('falls back to idle for rows the sheet lacks', () => {
    const idleOnly: SpriteSheet = { ...sheet, animations: { idle: sheet.animations.idle! } };
    expect(pickCell(idleOnly, { state: 'attacking', sinceMs: 0 })?.name).toBe('idle');
    expect(pickCell(idleOnly, { state: 'idle', sinceMs: 0, hitSinceMs: 0 })?.name).toBe('idle');
    expect(pickCell({ ...sheet, animations: {} }, { state: 'idle', sinceMs: 0 })).toBeNull();
  });
});

describe('fx and zoom', () => {
  const fx = { src: 'fx/fx_hit.png', frame: [32, 32] as [number, number], frames: 4, fps: 12 };
  it('plays an effect once', () => {
    expect(fxFrame(fx, 0)).toBe(0);
    expect(fxFrame(fx, 200)).toBe(2);
    expect(fxFrame(fx, 334)).toBeNull();
    expect(fxFrame(fx, -5)).toBeNull();
  });
  it('zooms by whole numbers, at least 1', () => {
    expect(integerZoom(0)).toBe(1);
    expect(integerZoom(7.2)).toBe(1);
    expect(integerZoom(24)).toBe(2); // 1.5 rounds up
    expect(integerZoom(35)).toBe(2);
    expect(integerZoom(48)).toBe(3);
  });
});

describe('parseManifest sprites and fx', () => {
  it('reads sheets and effects, drops malformed ones, keeps the scale', () => {
    const m = parseManifest({
      version: 1,
      scale: { art_px_per_map_unit: 16 },
      icons: {},
      sprites: {
        monsters: {
          forest_boar: {
            src: 'sprites/monsters/forest_boar.png',
            frame: [32, 32],
            anchor: [16, 28],
            facing: 'right',
            animations: {
              idle: { row: 0, frames: 4, fps: 6, loop: true },
              death: { row: 4, frames: 4, fps: 6, loop: false, hold_last: true },
              bad: { row: -1, frames: 4, fps: 6 },
            },
          },
          broken: { src: 3 },
        },
      },
      fx: { fx_hit: { src: 'fx/fx_hit.png', frame: [32, 32], frames: 4, fps: 12 }, nope: {} },
    });
    expect(m?.artPxPerUnit).toBe(16);
    expect(Object.keys(m?.sprites?.monsters ?? {})).toEqual(['forest_boar']);
    expect(m?.sprites?.monsters?.forest_boar?.animations.death?.holdLast).toBe(true);
    expect(Object.keys(m?.sprites?.monsters?.forest_boar?.animations ?? {})).toEqual([
      'idle',
      'death',
    ]);
    expect(Object.keys(m?.fx ?? {})).toEqual(['fx_hit']);
  });
});

describe('parseManifest battlefields', () => {
  it('keeps well-formed battlefield images and drops the rest', () => {
    const m = parseManifest({
      version: 1,
      icons: {},
      battlefields: {
        forest: { src: 'battlefields/forest.png', size: [768, 512] },
        broken: { src: 3 },
      },
    });
    expect(m?.battlefields).toEqual({
      forest: { src: 'battlefields/forest.png', size: [768, 512] },
    });
  });
});
