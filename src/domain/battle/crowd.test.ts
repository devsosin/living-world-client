import { CrowdTimeline } from './crowd';
import { unitAnimation } from './animation';
import { sampleFrames, interpolateUnits } from './index';
import type { BattleFrame, BattleStartInfo, FrameEvent, UnitState } from './types';

const start: BattleStartInfo = {
  battle_id: 1,
  map: { width: 48, height: 32 },
  tick_ms: 100,
  max_ticks: 100,
  units: [
    { id: 10, side: 'allied', is_player: true, max_hp: 50, max_mp: 0 },
    { id: 20, side: 'hostile', is_player: false, max_hp: 30, max_mp: 0 },
  ],
};
const frame = (
  tick: number,
  x: number,
  state: UnitState = 'idle',
  events: FrameEvent[] = [],
): BattleFrame => ({
  battle_id: 1,
  tick,
  units: [
    { id: 10, pos: [x, 5], hp: 50, mp: 0, cd: [], state: 'idle' },
    { id: 20, pos: [40, 8], hp: 30, mp: 0, cd: [], state },
  ],
  events,
});
const hit: FrameEvent = {
  type: 'attacked',
  attacker: 10,
  target: 20,
  hit: true,
  damage: 7,
  critical: true,
  target_hp: 23,
};

describe('CrowdTimeline', () => {
  it('blends positions like the frame-based interpolation and holds the newest', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(frame(1, 10), 1000);
    tl.ingest(frame(2, 20), 1100);
    // Render delay is 1.5 ticks: at local 1250 ms the picture is at tick 1 + 1.5 - 1.5... use the clock itself.
    expect(tl.sample(1100 + 150)).toBe(true);
    const tick = tl.renderTick;
    expect(tick).toBeGreaterThan(1);
    const s = sampleFrames(
      [
        { frame: frame(1, 10), at: 1000 },
        { frame: frame(2, 20), at: 1100 },
      ],
      tick,
    )!;
    const expected = interpolateUnits(s.previous, s.current, s.t)[0]!.pos[0];
    expect(tl.x[0]).toBeCloseTo(expected, 3);
    tl.sample(1100 + 5000);
    expect(tl.x[0]).toBe(20);
  });

  it('ignores repeated or older ticks and unknown units', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(frame(2, 10), 1000);
    tl.ingest(frame(2, 99), 1010);
    tl.ingest(frame(1, 99), 1020);
    tl.sample(1000);
    expect(tl.cur?.x[0]).toBe(10);
    const odd = frame(3, 11);
    odd.units.push({ id: 999, pos: [1, 1], hp: 1, mp: 0, cd: [], state: 'idle' });
    expect(() => tl.ingest(odd, 1100)).not.toThrow();
  });

  it('times state and hits the way unitAnimation does', () => {
    const frames = [frame(1, 10), frame(2, 10, 'attacking'), frame(3, 10, 'attacking', [hit])];
    const tl = new CrowdTimeline(start);
    frames.forEach((f, i) => tl.ingest(f, 1000 + i * 100));
    tl.sample(1000 + 2 * 100 + 40);
    const a = unitAnimation(20, frames.slice(0, 2), frames[2]!, tl.renderTick, 100)!;
    expect(tl.sinceMs(1)).toBeCloseTo(a.sinceMs, 6);
    expect(tl.hitSinceMs(1)).toBeCloseTo(a.hitSinceMs!, 6);
    expect(tl.pops).toMatchObject([{ slot: 1, kind: 'crit', text: '치명타 -7' }]);
  });

  it('shows a unit that is defeated in the first frame as long fallen', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(frame(5, 10, 'defeated'), 1000);
    tl.sample(1000);
    expect(tl.sinceMs(1)).toBe(Infinity);
  });

  it('drops hit records once the effect window passed and caps what it keeps', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(frame(1, 10, 'idle', [hit]), 1000);
    tl.sample(1000);
    expect(tl.hits).toHaveLength(1);
    tl.ingest(frame(30, 10), 4000);
    tl.sample(4000 + 100);
    expect(tl.hits).toHaveLength(0);
    const many = frame(
      40,
      10,
      'idle',
      Array.from({ length: 2000 }, () => hit),
    );
    tl.ingest(many, 5000);
    expect(tl.hits.length).toBeLessThanOrEqual(600);
  });

  it('keeps a skill bubble for its user and drops it after the bubble window', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(
      frame(5, 10, 'idle', [{ type: 'unit_skill_used', unit: 20, skill: 'pack_hunt', tick: 5 }]),
      1000,
    );
    tl.sample(1100);
    expect(tl.skills).toMatchObject([{ slot: 1, skill: 'pack_hunt', startTick: 4 }]);
    tl.ingest(frame(60, 10), 6000);
    tl.sample(6200);
    expect(tl.skills).toEqual([]);
  });
});

describe('skill damage and heals in the crowd timeline (#283)', () => {
  const frameWith = (tick: number, events: FrameEvent[]) => frame(tick, 10, 'idle', events);

  it('floats the damage a skill reports over its target; no number without damage or target', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(
      frameWith(1, [
        { type: 'skill_used', unit: 10, skill: 'fireball', target: 20, damage: 18 },
        { type: 'skill_used', unit: 10, skill: 'guard' },
        { type: 'unit_skill_used', unit: 20, skill: 'pack_hunt', target: 10, tick: 1 },
        { type: 'unit_skill_used', unit: 20, skill: 'pack_hunt', target: 10, tick: 1, damage: 5 },
      ]),
      1000,
    );
    expect(tl.pops.map((p) => [p.slot, p.kind, p.text])).toEqual([
      [1, 'skill', '-18'],
      [0, 'skill', '-5'],
    ]);
    expect(tl.hits).toEqual([]);
  });

  it('records the effect of a skill with its own art, with or without damage', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(
      frameWith(1, [
        { type: 'skill_used', unit: 10, skill: 'fireball', target: 20, damage: 18 },
        { type: 'skill_used', unit: 10, skill: 'guard', target: 20 },
      ]),
      1000,
    );
    expect(tl.skillFx).toEqual([{ slot: 1, startTick: 0, id: 'fx_fireball' }]);
  });

  it('records a heal for the fx_heal sheet and a green pop', () => {
    const tl = new CrowdTimeline(start);
    tl.ingest(
      frameWith(1, [{ type: 'healed', unit: 10, target: 20, amount: 6, target_hp: 30 }]),
      1000,
    );
    expect(tl.heals).toEqual([{ slot: 1, startTick: 0 }]);
    expect(tl.hits).toEqual([]);
    expect(tl.pops.map((p) => [p.kind, p.text])).toEqual([['heal', '힐 +6']]);
  });
});
