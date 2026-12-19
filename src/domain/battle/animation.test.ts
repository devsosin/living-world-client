import { hitEffects, renderTickOf, unitAnimation } from './animation';
import type { BattleFrame, FrameEvent, UnitState } from './types';

const frame = (tick: number, state: UnitState, events: FrameEvent[] = []): BattleFrame => ({
  battle_id: 1,
  tick,
  units: [
    { id: 1, pos: [10, 10], hp: 50, mp: 0, cd: [], state: 'idle' },
    { id: 2, pos: [20, 10], hp: 30, mp: 0, cd: [], state },
  ],
  events,
});
const hit = (): FrameEvent => ({
  type: 'attacked',
  attacker: 1,
  target: 2,
  hit: true,
  damage: 5,
  target_hp: 25,
});
const TICK = 100;

describe('renderTickOf', () => {
  it('blends previous -> current by t, clamped', () => {
    expect(renderTickOf(frame(4, 'idle'), frame(5, 'idle'), 0.5)).toBe(4.5);
    expect(renderTickOf(frame(4, 'idle'), frame(6, 'idle'), 9)).toBe(6);
    expect(renderTickOf(null, frame(5, 'idle'), 0.2)).toBe(5);
  });
});

describe('unitAnimation', () => {
  const history = [
    frame(1, 'idle'),
    frame(2, 'idle'),
    frame(3, 'attacking'),
    frame(4, 'attacking'),
  ];
  it('counts time from the start of the interval in which the state began', () => {
    // attacking since tick 3 -> began during 2..3
    expect(unitAnimation(2, history, history[3]!, 4, TICK)).toEqual({
      state: 'attacking',
      sinceMs: 200,
    });
    expect(unitAnimation(2, history, history[3]!, 3.5, TICK)?.sinceMs).toBeCloseTo(150);
  });
  it('ignores newer buffered frames and returns null for unknown units', () => {
    const buf = [...history, frame(5, 'moving')];
    expect(unitAnimation(2, buf, history[3]!, 4, TICK)?.state).toBe('attacking');
    expect(unitAnimation(99, buf, history[3]!, 4, TICK)).toBeNull();
  });
  it('shows a unit that is defeated from the first frame as fallen long ago', () => {
    const h = [frame(7, 'defeated'), frame(8, 'defeated')];
    expect(unitAnimation(2, h, h[1]!, 8, TICK)?.sinceMs).toBe(Infinity);
    const fell = [frame(7, 'idle'), frame(8, 'defeated')];
    expect(unitAnimation(2, fell, fell[1]!, 8, TICK)?.sinceMs).toBe(100);
  });
  it('reports the latest hit on the unit within the window', () => {
    const h = [frame(1, 'idle'), frame(2, 'idle', [hit()]), frame(3, 'idle')];
    expect(unitAnimation(2, h, h[2]!, 3, TICK)?.hitSinceMs).toBe(200);
    expect(unitAnimation(1, h, h[2]!, 3, TICK)?.hitSinceMs).toBeUndefined();
    expect(unitAnimation(2, h, h[2]!, 30, TICK)?.hitSinceMs).toBeUndefined(); // long over
    const miss: FrameEvent = { ...hit(), hit: false, damage: 0 } as FrameEvent;
    expect(
      unitAnimation(2, [frame(2, 'idle', [miss])], frame(2, 'idle', [miss]), 2, TICK)?.hitSinceMs,
    ).toBeUndefined();
  });
});

describe('hitEffects', () => {
  it('plays a skill with its own art over the target, no effect for other skills or a missing target', () => {
    const skill = (name: string, target?: number) =>
      ({ type: 'skill_used', unit: 1, skill: name, ...(target ? { target } : {}) }) as FrameEvent;
    const f = frame(1, 'idle', [skill('fireball', 2), skill('guard', 2), skill('fireball')]);
    expect(hitEffects([f], f, 1, TICK).map((e) => [e.id, e.target])).toEqual([['fx_fireball', 2]]);
  });

  it('lists hits inside the window with their own clock, none for misses or old hits', () => {
    const miss = { ...hit(), hit: false } as FrameEvent;
    const h = [frame(1, 'idle', [hit()]), frame(3, 'idle', [miss, hit()])];
    const fx = hitEffects(h, h[1]!, 3, TICK);
    expect(fx.map((e) => [e.key, e.target, e.elapsedMs])).toEqual([
      ['1:0:fx_hit:2', 2, 300],
      ['3:1:fx_hit:2', 2, 100],
    ]);
    expect(fx[1]!.pos).toEqual([20, 10]);
    expect(hitEffects(h, h[1]!, 3.5, TICK)[1]?.elapsedMs).toBeCloseTo(150);
    expect(hitEffects(h, h[1]!, 11.5, TICK).map((e) => e.key)).toEqual(['3:1:fx_hit:2']); // first one is over
    expect(hitEffects(h, h[1]!, 20, TICK)).toEqual([]);
  });
});
