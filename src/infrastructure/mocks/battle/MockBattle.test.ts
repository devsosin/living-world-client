import type { BattleEnd, BattleFrame } from '@/domain/battle';
import { MockBattle } from './MockBattle';

function run(battle: MockBattle, until = 400) {
  const frames: BattleFrame[] = [];
  let end: BattleEnd | null = null;
  while (!end && frames.length < until) {
    const s = battle.step();
    frames.push(s.frame);
    end = s.end;
  }
  return { frames, end };
}

const body = (r: { body: unknown }) =>
  r.body as { status: string; code?: string; applied_tick?: number };

describe('MockBattle', () => {
  it('is deterministic for a seed and ends within the tick cap', () => {
    const a = run(new MockBattle(7, 3));
    const b = run(new MockBattle(7, 3));
    expect(a).toEqual(b);
    expect(a.end).not.toBeNull();
    expect(a.frames.length).toBeLessThanOrEqual(150);
    expect(a.frames.map((f) => f.tick)).toEqual(a.frames.map((_, i) => i + 1));
  });

  it('without input the player walks to the wolf and fights', () => {
    const { frames } = run(new MockBattle(), 30);
    const first = frames[0]!.units[0]!.pos;
    expect(first[0]).toBeGreaterThan(4);
    expect(frames.flatMap((f) => f.events).some((e) => e.type === 'attacked')).toBe(true);
  });

  it('move_unit is accepted for the next tick and moves the player; fled at the edge', () => {
    const battle = new MockBattle();
    const r = battle.submit({ action_id: 'move_unit', to: { x: 0, y: 8 } });
    expect(body(r)).toEqual({ status: 'accepted', battle_id: 7, applied_tick: 1 });
    expect(battle.currentTick).toBe(0); // nothing changes until the server ticks
    const { end } = run(battle);
    expect(end?.result.type).toBe('fled');
  });

  it('use_skill: out of range, then fireball with MP and cooldown shown in the frame', () => {
    const battle = new MockBattle();
    expect(
      body(battle.submit({ action_id: 'use_skill', skill_id: 'fireball', target_id: 2 })).code,
    ).toBe('OUT_OF_RANGE');
    for (let i = 0; i < 12; i++) battle.step();
    const ok = battle.submit({ action_id: 'use_skill', skill_id: 'fireball', target_id: 2 });
    expect(body(ok).status).toBe('accepted');
    const { frame } = battle.step();
    expect(frame.events).toContainEqual({
      type: 'skill_used',
      unit: 1,
      skill: 'fireball',
      target: 2,
      damage: 9,
    });
    expect(frame.units[0]).toMatchObject({ mp: 8, state: 'casting' });
    expect(frame.units[0]!.cd).toEqual([{ skill: 'fireball', ticks: 25 }]);
    expect(
      body(battle.submit({ action_id: 'use_skill', skill_id: 'fireball', target_id: 2 })).code,
    ).toBe('ON_COOLDOWN');
  });

  it('rejects bad input in server order and after the end', () => {
    const battle = new MockBattle();
    expect(body(battle.submit({ action_id: 'move_unit', to: { x: -1, y: 0 } })).code).toBe(
      'INVALID_ACTION',
    );
    expect(body(battle.submit({ action_id: 'tame', target_id: 9 })).code).toBe('TARGET_NOT_FOUND');
    expect(body(battle.submit({ action_id: 'tame', target_id: 2 })).code).toBe('OUT_OF_RANGE');
    const { end } = run(battle);
    expect(end).not.toBeNull();
    const r = battle.submit({ action_id: 'set_auto' });
    expect(r.status).toBe(409);
    expect(body(r).code).toBe('BATTLE_ENDED');
  });

  it('tame succeeds on a weakened wolf and ends the battle', () => {
    const battle = new MockBattle();
    for (let i = 0; i < 12; i++) battle.step();
    battle.submit({ action_id: 'use_skill', skill_id: 'fireball', target_id: 2 });
    battle.step();
    let tamed: BattleEnd | null = null;
    const frames: BattleFrame[] = [];
    for (let i = 0; i < 40 && !tamed; i++) {
      if (battle.submit({ action_id: 'tame', target_id: 2 }).status === 200) {
        const s = battle.step();
        frames.push(s.frame);
        if (s.frame.events.some((e) => e.type === 'tame_attempted' && e.success)) tamed = s.end;
      } else battle.step();
    }
    expect(tamed?.result).toEqual({ type: 'victory', experience: 0, gold: 0, drops: [] });
    expect(tamed?.tamed).toEqual([{ id: 2, species: 'wolf', hp: expect.any(Number), max_hp: 40 }]);
    expect(frames.at(-1)!.units.map((u) => u.id)).toEqual([1]);
    expect(tamed?.tamed[0]!.hp).toBeLessThanOrEqual(20);
  });
});

describe('MockBattle available_actions', () => {
  const find = (f: BattleFrame, id: string) =>
    f.available_actions!.find((c) => (c.skill_id ?? c.action_id) === id)!;

  it('offers candidates that match what submit would accept', () => {
    const b = new MockBattle(7, 1);
    const first = b.frame();
    expect(find(first, 'tame')).toMatchObject({ enabled: false, reason: 'OUT_OF_RANGE' });
    expect(find(first, 'fireball')).toMatchObject({ enabled: false, reason: 'OUT_OF_RANGE' });
    expect(find(first, 'guard').enabled).toBe(true);
    let f = first;
    for (let i = 0; i < 12; i++) f = b.step().frame;
    expect(find(f, 'tame').enabled).toBe(true);
    expect(b.submit({ action_id: 'tame', target_id: 2 }).status).toBe(200);
  });

  it('puts a used skill on cooldown and offers no actions once the battle is over', () => {
    const b = new MockBattle(7, 1);
    b.submit({ action_id: 'use_skill', skill_id: 'guard' });
    const f = b.step().frame;
    expect(find(f, 'guard')).toMatchObject({ enabled: false, reason: 'ON_COOLDOWN' });
    expect(run(b).frames.at(-1)!.available_actions).toEqual([]);
  });
});

describe('MockBattle fleeing wolf', () => {
  it('flees below the HP ratio, shows the fleeing state and still ends in a victory', () => {
    const b = new MockBattle(7, 1, 0.9);
    for (let i = 0; i < 12; i++) b.step();
    b.submit({ action_id: 'use_skill', skill_id: 'fireball', target_id: 2 });
    let last = b.step();
    expect(last.frame.units[1]!.state).toBe('fleeing');
    for (let i = 0; i < 200 && !last.end; i++) last = b.step();
    expect(last.end?.result).toMatchObject({ type: 'victory' });
  });
});
