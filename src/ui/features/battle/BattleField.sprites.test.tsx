import { render, screen } from '@testing-library/react';
import type { AssetManifest } from '@/domain/assets';
import { AssetsContext } from '@/ui/hooks/assetsContext';
import { BattleField } from './BattleField';
import type { BattleFieldView, UnitMarker } from './fieldView';

const sheet = {
  src: 'sprites/monsters/forest_boar.png',
  frame: [32, 32] as [number, number],
  anchor: [16, 28] as [number, number],
  facing: 'right' as const,
  animations: {
    idle: { row: 0, frames: 4, fps: 6, loop: true },
    attack: { row: 2, frames: 4, fps: 10, loop: false },
  },
};
const manifest: AssetManifest = {
  version: 1,
  icons: {},
  sprites: { monsters: { forest_boar: sheet } },
  fx: { fx_hit: { src: 'fx/fx_hit.png', frame: [32, 32], frames: 4, fps: 12 } },
};

const unit = (id: number, over: Partial<UnitMarker>): UnitMarker => ({
  id,
  label: `u${id}`,
  side: 'hostile',
  isPlayer: false,
  pos: [20, 10],
  hp: 10,
  maxHp: 10,
  hpRatio: 1,
  mp: 0,
  maxMp: 0,
  state: 'idle',
  defeated: false,
  casting: false,
  fleeing: false,
  cooldowns: [],
  description: `unit ${id}`,
  ...over,
});
const view = (units: UnitMarker[], effects: BattleFieldView['effects'] = []): BattleFieldView => ({
  width: 48,
  height: 32,
  fleeZoneWidth: 4,
  units,
  flash: null,
  effects,
});
const draw = (v: BattleFieldView, m: AssetManifest | null = manifest) =>
  render(
    <AssetsContext value={m}>
      <BattleField view={v} />
    </AssetsContext>,
  );

describe('BattleField sprites', () => {
  it('draws a sheet for a unit whose species has one, mirrored for enemies and not for allies', () => {
    draw(
      view([
        unit(1, { side: 'allied', appearance: { species: 'forest_boar' } }),
        unit(2, {
          appearance: { species: 'forest_boar' },
          state: 'attacking',
          animation: { state: 'attacking', sinceMs: 120 },
        }),
      ]),
    );
    const [ally, enemy] = screen.getAllByTestId('unit-sprite');
    expect(ally).toHaveAttribute('data-flipped', 'false');
    expect(ally).toHaveAttribute('data-anim', 'idle');
    expect(enemy).toHaveAttribute('data-flipped', 'true');
    expect(enemy).toHaveAttribute('data-anim', 'attack');
    expect(enemy).toHaveAttribute('data-frame', '1');
    const img = enemy!.querySelector('image')!;
    expect(img.getAttribute('href')).toBe('/assets/sprites/monsters/forest_boar.png');
    expect(img.style.imageRendering).toBe('pixelated');
    expect(enemy!.querySelector('svg')).toHaveAttribute('viewBox', '32 64 32 32'); // frame 1 of row 2
  });

  it('keeps the glyph for units without a sheet or without a manifest', () => {
    const v = view([unit(2, { appearance: { species: 'wolf' } })]);
    draw(v);
    expect(screen.queryByTestId('unit-sprite')).toBeNull();
    expect(screen.getByTestId('unit-2').querySelector('polygon')).not.toBeNull();
  });

  it('draws the glyph while the manifest is missing', () => {
    draw(view([unit(2, { appearance: { species: 'forest_boar' } })]), null);
    expect(screen.queryByTestId('unit-sprite')).toBeNull();
    expect(screen.getByTestId('unit-2').querySelector('polygon')).not.toBeNull();
  });

  it('plays a hit effect over its target and skips it without an fx sheet', () => {
    const fx = [
      {
        key: 'a',
        id: 'fx_hit' as const,
        target: 2,
        pos: [20, 10] as [number, number],
        elapsedMs: 170,
      },
    ];
    const units = [unit(2, { appearance: { species: 'forest_boar' } })];
    const { unmount } = draw(view(units, fx));
    expect(screen.getByTestId('hit-fx')).toHaveAttribute('data-frame', '2');
    unmount();
    draw(view(units, fx), { ...manifest, fx: {} });
    expect(screen.queryByTestId('hit-fx')).toBeNull();
  });

  it('shows no effect once it has played through', () => {
    const fx = [
      {
        key: 'a',
        id: 'fx_hit' as const,
        target: 2,
        pos: [20, 10] as [number, number],
        elapsedMs: 900,
      },
    ];
    draw(view([unit(2, {})], fx));
    expect(screen.queryByTestId('hit-fx')).toBeNull();
  });
});
