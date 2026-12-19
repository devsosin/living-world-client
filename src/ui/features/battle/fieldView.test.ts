import type { BattleFrame, BattleStartInfo, FrameUnit } from '@/domain/battle';
import { buildBattleView, TAME_FLASH_TICKS, unitLabels } from './fieldView';

const start: BattleStartInfo = {
  battle_id: 7,
  map: { width: 24, height: 16 },
  tick_ms: 200,
  max_ticks: 150,
  units: [
    { id: 1, side: 'allied', is_player: true, max_hp: 60, max_mp: 20 },
    { id: 2, side: 'hostile', is_player: false, max_hp: 40, max_mp: 0 },
    { id: 3, side: 'hostile', is_player: false, max_hp: 40, max_mp: 0 },
  ],
};

const unit = (id: number, x: number, hp = 40, state: FrameUnit['state'] = 'idle'): FrameUnit => ({
  id,
  pos: [x, 8],
  hp,
  mp: 0,
  cd: [],
  state,
});
const frame = (
  tick: number,
  units: FrameUnit[],
  events: BattleFrame['events'] = [],
): BattleFrame => ({
  battle_id: 7,
  tick,
  units,
  events,
});

describe('unitLabels', () => {
  it('names the player "나" and numbers the rest per side', () => {
    expect([...unitLabels(start).values()]).toEqual(['나', '적 1', '적 2']);
  });
});

describe('buildBattleView', () => {
  const prev = frame(1, [unit(1, 4, 60), unit(2, 18)]);
  const cur = frame(2, [unit(1, 5, 60), unit(2, 16, 30, 'attacking')]);

  it('interpolates positions between frames but takes HP and state from the current frame', () => {
    const view = buildBattleView(start, prev, cur, 0.5, []);
    const wolf = view.units.find((u) => u.id === 2)!;
    expect(wolf.pos).toEqual([17, 8]);
    expect(wolf.hp).toBe(30);
    expect(wolf.hpRatio).toBeCloseTo(0.75);
    expect(wolf.state).toBe('attacking');
  });

  it('holds the latest position for a late frame (t is clamped, no extrapolation)', () => {
    const view = buildBattleView(start, prev, cur, 3, []);
    expect(view.units.find((u) => u.id === 1)!.pos).toEqual([5, 8]);
  });

  it('draws the player last and the fallen first', () => {
    const f = frame(2, [unit(1, 5, 60), unit(2, 16, 0, 'defeated'), unit(3, 10)]);
    const view = buildBattleView(start, null, f, 1, []);
    expect(view.units.map((u) => u.id)).toEqual([2, 3, 1]);
    expect(view.units[0]!.defeated).toBe(true);
    expect(view.units.at(-1)!.isPlayer).toBe(true);
  });

  it('flags casting and keeps cooldowns', () => {
    const f = frame(2, [{ ...unit(1, 5, 60, 'casting'), cd: [{ skill: 'fireball', ticks: 25 }] }]);
    const p = buildBattleView(start, null, f, 1, []).units[0]!;
    expect(p.casting).toBe(true);
    expect(p.cooldowns).toEqual([{ skill: 'fireball', ticks: 25 }]);
  });

  it('exposes the flee zone width and map size', () => {
    const view = buildBattleView(start, null, cur, 1, []);
    expect([view.width, view.height, view.fleeZoneWidth]).toEqual([24, 16, 1.5]);
  });

  it('draws the flee band the server names, else the 1.5 edge band', () => {
    const wide = buildBattleView({ ...start, flee_zone_width: 0.5 }, null, cur, 1, []);
    expect(wide.fleeZoneWidth).toBe(0.5);
  });

  it('flashes a tame attempt at the target, also after the target left the frame', () => {
    const attempt = { tick: 2, unit: 1, target: 2, success: true };
    const gone = frame(2, [unit(1, 5, 60)]);
    const view = buildBattleView(start, prev, gone, 1, [attempt]);
    expect(view.flash).toEqual({
      target: 2,
      pos: [18, 8],
      startTick: 1,
      success: true,
      text: '적 1 포획 성공!',
    });
  });

  it('plays the tame effect of the verdict where the target stood', () => {
    const attempt = { tick: 2, unit: 1, target: 2, success: true };
    const gone = frame(2, [unit(1, 5, 60)]);
    const view = buildBattleView(start, prev, gone, 1, [attempt], undefined, {
      history: [prev, gone],
      tickMs: 100,
    });
    expect(view.effects.map((e) => [e.id, e.pos, e.elapsedMs])).toEqual([
      ['fx_tame', [18, 8], 100],
    ]);
    const fail = buildBattleView(
      start,
      prev,
      gone,
      1,
      [{ ...attempt, success: false }],
      undefined,
      {
        history: [prev, gone],
        tickMs: 100,
      },
    );
    expect(fail.effects.map((e) => e.id)).toEqual(['fx_tame_fail']);
  });

  it('drops the flash after a few ticks', () => {
    const attempt = { tick: 2, unit: 1, target: 2, success: false };
    const late = frame(2 + TAME_FLASH_TICKS + 1, [unit(1, 5, 60), unit(2, 16)]);
    expect(buildBattleView(start, null, late, 1, [attempt]).flash).toBeNull();
  });
});

describe('fleeing units', () => {
  it('marks a fleeing enemy and describes it as 도주 중', () => {
    const f = frame(2, [unit(1, 5, 60), unit(2, 16, 10, 'fleeing')]);
    const wolf = buildBattleView(start, null, f, 1, []).units.find((u) => u.id === 2)!;
    expect(wolf.fleeing).toBe(true);
    expect(wolf.defeated).toBe(false);
    expect(wolf.description).toContain('도주 중');
  });

  it('is not fleeing once defeated', () => {
    const f = frame(2, [unit(1, 5, 60), unit(2, 16, 0, 'fleeing')]);
    expect(buildBattleView(start, null, f, 1, []).units.find((u) => u.id === 2)!.fleeing).toBe(
      false,
    );
  });
});

describe('field size comes from the battle start info', () => {
  it('uses the server map size, not a fixed 24×16', () => {
    const big: BattleStartInfo = { ...start, map: { width: 48, height: 32 } };
    const view = buildBattleView(big, null, frame(1, [unit(1, 40)]), 1, []);
    expect([view.width, view.height]).toEqual([48, 32]);
  });
});

describe('background terrain', () => {
  const f = frame(1, [unit(1, 5), unit(2, 9), unit(3, 12)]);
  it('carries the server setting.terrain, and none when the server sent nothing', () => {
    expect(buildBattleView(start, null, f, 0, []).terrain).toBeUndefined();
    const withTerrain = { ...start, setting: { terrain: 'swamp' } };
    expect(buildBattleView(withTerrain, null, f, 0, []).terrain).toBe('swamp');
    expect('terrain' in buildBattleView({ ...start, setting: {} }, null, f, 0, [])).toBe(false);
  });
});

describe('attack range', () => {
  it('uses the server range, 1.5 when missing, and shows it in the description', () => {
    const s: BattleStartInfo = {
      ...start,
      units: [{ ...start.units[0]!, attack_range: 5 }, start.units[1]!],
    };
    const f = frame(1, [unit(1, 4, 60), unit(2, 18)]);
    const v = buildBattleView(s, null, f, 1, []);
    expect(v.units.find((u) => u.id === 1)?.attackRange).toBe(5);
    expect(v.units.find((u) => u.id === 2)?.attackRange).toBe(1.5);
    expect(v.units.find((u) => u.id === 1)?.description).toContain('사거리 5');
  });
});
