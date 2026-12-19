import { fireEvent, render, screen } from '@testing-library/react';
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
  sprites: {
    monsters: { forest_boar: sheet },
    characters: { adventurer: sheet },
    weapons: { dagger: { ...sheet, src: 'sprites/weapons/dagger.png' } },
  },
  fx: { fx_hit: { src: 'fx/fx_hit.png', frame: [32, 32], frames: 4, fps: 12 } },
};

const unit = (id: number, over: Partial<UnitMarker>): UnitMarker => ({
  id,
  label: `u${id}`,
  side: 'hostile',
  isPlayer: false,
  partner: false,
  pos: [20, 10],
  hp: 10,
  maxHp: 10,
  hpRatio: 1,
  attackRange: 1.5,
  mp: 0,
  maxMp: 0,
  state: 'idle',
  defeated: false,
  casting: false,
  fleeing: false,
  cooldowns: [],
  cooldownTicks: 0,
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
  pops: [],
  skills: [],
});
const draw = (v: BattleFieldView, m: AssetManifest | null = manifest) =>
  render(
    <AssetsContext value={m}>
      <BattleField view={v} />
    </AssetsContext>,
  );

describe('BattleField background', () => {
  const withFields: AssetManifest = {
    ...manifest,
    battlefields: { forest: { src: 'battlefields/forest.png', size: [768, 512] } },
  };
  it('draws the terrain background under the field and keeps the border', () => {
    draw({ ...view([]), terrain: 'forest' }, withFields);
    const bg = screen.getByTestId('battle-background');
    expect(bg).toHaveAttribute('href', '/assets/battlefields/forest.png');
    expect(bg).toHaveAttribute('width', '48');
    expect(bg).toHaveAttribute('height', '32');
    expect(screen.getByTestId('flee-zone')).toBeInTheDocument();
  });
  it('falls back to the plain field without a terrain, with an unknown one, or without the image', () => {
    draw(view([]), withFields);
    expect(screen.queryByTestId('battle-background')).toBeNull();
    draw({ ...view([]), terrain: 'lava' }, withFields);
    draw({ ...view([]), terrain: 'forest' }, manifest);
    draw({ ...view([]), terrain: 'constructor' }, withFields);
    expect(screen.queryByTestId('battle-background')).toBeNull();
  });
  it('drops a background that fails to load', () => {
    draw({ ...view([]), terrain: 'forest' }, withFields);
    fireEvent.error(screen.getByTestId('battle-background'));
    expect(screen.queryByTestId('battle-background')).toBeNull();
  });
});

describe('BattleField inside the border', () => {
  it('shifts the drawing of a unit at the top edge down so its sprite and HP bar stay inside', () => {
    draw(view([unit(1, { pos: [20, 0.5], appearance: { species: 'forest_boar' } })]));
    const g = screen.getByTestId('unit-1');
    const [, , ty] = /translate\(([-\d.]+) ([-\d.]+)\)/
      .exec(g.getAttribute('transform')!)!
      .map(Number) as [number, number, number];
    expect(ty).toBeGreaterThan(0.5);
    expect(g).toHaveAttribute('data-y', '0.50'); // the server position is unchanged
  });
  it('leaves a unit in the middle where the server put it', () => {
    draw(view([unit(1, { pos: [20, 16], appearance: { species: 'forest_boar' } })]));
    expect(screen.getByTestId('unit-1')).toHaveAttribute('transform', 'translate(20 16)');
  });
});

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

  it('draws the weapon overlay over a player body in the same animation cell', () => {
    draw(
      view([
        unit(1, {
          side: 'allied',
          isPlayer: true,
          appearance: { job: 'adventurer', weapon_type: 'dagger' },
          state: 'attacking',
          animation: { state: 'attacking', sinceMs: 120 },
        }),
        unit(2, { side: 'allied', isPlayer: true, appearance: { job: 'adventurer' } }),
      ]),
    );
    const weapon = screen.getByTestId('weapon-sprite');
    expect(screen.getAllByTestId('unit-sprite')).toHaveLength(2);
    expect(weapon).toHaveAttribute('data-anim', 'attack');
    expect(weapon).toHaveAttribute('data-frame', '1');
    expect(weapon.querySelector('image')!.getAttribute('href')).toBe(
      '/assets/sprites/weapons/dagger.png',
    );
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

describe('BattleField attack range', () => {
  it('rings the player with its attack range and others only on hover', () => {
    draw(view([unit(1, { isPlayer: true, side: 'allied', attackRange: 5 }), unit(2, {})]), null);
    expect(screen.getByTestId('attack-range-1')).toHaveAttribute('r', '5');
    expect(screen.queryByTestId('attack-range-2')).toBeNull();
    fireEvent.pointerEnter(screen.getByTestId('unit-2'));
    expect(screen.getByTestId('attack-range-2')).toHaveAttribute('r', '1.5');
  });

  it('draws no ring for a fallen player', () => {
    draw(view([unit(1, { isPlayer: true, side: 'allied', defeated: true })]), null);
    expect(screen.queryByTestId('attack-range-1')).toBeNull();
  });
});

describe('BattleField tap to select (CLT-333)', () => {
  const player = unit(1, { isPlayer: true, side: 'allied', attackRange: 5 });
  const enemy = unit(2, { attackRange: 8, label: '궁수' });
  const drawLive = (onMoveTo = vi.fn()) => {
    render(<BattleField view={view([player, enemy])} onMoveTo={onMoveTo} />);
    return onMoveTo;
  };

  it('a tap on a unit rings it and shows 사거리 without ordering a move; a second tap clears it', () => {
    const onMoveTo = drawLive();
    expect(screen.queryByTestId('attack-range-2')).toBeNull();
    fireEvent.click(screen.getByTestId('unit-hit-2'));
    expect(screen.getByTestId('attack-range-2')).toHaveAttribute('r', '8');
    expect(screen.getByTestId('range-detail')).toHaveTextContent('궁수 · 사거리 8');
    expect(onMoveTo).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('unit-hit-2'));
    expect(screen.queryByTestId('attack-range-2')).toBeNull();
    expect(screen.queryByTestId('range-detail')).toBeNull();
  });

  it('a tap on empty ground still orders the move and keeps the selection', () => {
    const onMoveTo = drawLive();
    fireEvent.click(screen.getByTestId('unit-hit-2'));
    const field = screen.getByRole('img', { name: /전투 필드/ });
    field.getBoundingClientRect = () => new DOMRect(0, 0, 520, 360);
    fireEvent.click(field, { clientX: 260, clientY: 180 });
    expect(onMoveTo).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('attack-range-2')).toBeInTheDocument();
  });

  it('selecting another unit moves the ring to it', () => {
    drawLive();
    fireEvent.click(screen.getByTestId('unit-hit-2'));
    fireEvent.click(screen.getByTestId('unit-hit-1'));
    expect(screen.queryByTestId('attack-range-2')).toBeNull();
    expect(screen.getByTestId('range-detail')).toHaveTextContent('사거리 5');
  });
});
