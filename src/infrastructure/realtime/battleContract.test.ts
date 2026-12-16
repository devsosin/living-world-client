import { BATTLE_ERROR_STATUS, type BattleInputRequest } from '@/domain/battle';
import type { BattleEnd, BattleMessage } from '@/domain/battle';
import { battleFixtures as fx } from '@/infrastructure/mocks/battle/fixtures';
import { decodeServerMessage } from './decode';

const decode = (m: unknown) => decodeServerMessage(JSON.stringify(m));

describe('server battle fixtures (protocol/fixtures/battle)', () => {
  it('battle_frame decodes; omitted cd/events become empty arrays', () => {
    const msg = decode(fx.frame);
    expect(msg.type).toBe('battle');
    const m = (msg as { message: BattleMessage }).message;
    if (m.kind !== 'battle_frame') throw new Error('kind');
    expect(m.tick).toBe(12);
    expect(m.units[0]!.cd).toEqual([]);
    expect(m.units[1]!.cd).toEqual([{ skill: 'bite', ticks: 3 }]);
    expect(m.events[0]).toMatchObject({ type: 'attacked', damage: 9, target_hp: 31 });
  });

  it('battle_snapshot carries the start info and a frame without events', () => {
    const msg = decode(fx.snapshot);
    const m = (msg as { message: BattleMessage }).message;
    if (m.kind !== 'battle_snapshot') throw new Error('kind');
    expect(m.start.units.map((u) => u.side)).toEqual(['allied', 'hostile']);
    expect(m.start.tick_ms).toBe(200);
    expect(m.frame.events).toEqual([]);
  });

  it('battle_started / battle_ended are world events with seq and state_version', () => {
    expect(decode(fx.started)).toMatchObject({
      type: 'event',
      event: { seq: 51, state_version: 1250, kind: 'battle_started' },
    });
    expect(decode(fx.ended)).toMatchObject({
      type: 'event',
      event: { seq: 52, kind: 'battle_ended', payload: { result: { type: 'victory' } } },
    });
  });

  it('battle_ended: omitted tamed becomes [], a tamed list is kept', () => {
    const payload = (m: unknown) => (decode(m) as { event: { payload: BattleEnd } }).event.payload;
    expect(payload(fx.ended).tamed).toEqual([]);
    expect(payload(fx.endedTamed)).toMatchObject({
      result: { type: 'victory', gold: 0 },
      tamed: [{ id: 2, species: 'wolf', hp: 18, max_hp: 40 }],
    });
    const bad = { ...fx.endedTamed, payload: { ...fx.endedTamed.payload, tamed: [{ id: 2 }] } };
    expect(decode(bad).type).toBe('ignored');
  });

  it('tame_attempted frame events survive decoding with their verdict', () => {
    const event = { type: 'tame_attempted', unit: 1, target: 2, success: false };
    const m = decode({ ...fx.frame, events: [event] }) as { message: BattleMessage };
    expect(m.message).toMatchObject({ events: [event] });
  });

  it('rejects a malformed frame or start', () => {
    expect(decode({ ...fx.frame, tick: 'x' }).type).toBe('ignored');
    expect(decode({ ...fx.frame, units: [{ id: 1 }] }).type).toBe('ignored');
    expect(decode({ ...fx.started, payload: { battle_id: 7 } }).type).toBe('ignored');
  });

  it('input fixtures fit the request type; error codes have the server status', () => {
    const inputs: BattleInputRequest[] = [
      { ...fx.inputs.moveUnit, action_id: 'move_unit' },
      { ...fx.inputs.useSkill, action_id: 'use_skill' },
      { ...fx.inputs.tame, action_id: 'tame' },
      { ...fx.inputs.setAuto, action_id: 'set_auto' },
    ];
    expect(inputs.map((i) => i.battle_id)).toEqual([7, 7, 7, 7]);
    expect(
      BATTLE_ERROR_STATUS[fx.responses.rejected.code as keyof typeof BATTLE_ERROR_STATUS],
    ).toBe(422);
    expect(fx.responses.accepted).toEqual({ status: 'accepted', battle_id: 7, applied_tick: 13 });
  });
});

describe('available_actions', () => {
  it('decodes valid candidates, drops malformed ones, and stays absent when not sent', () => {
    const ok = { action_id: 'tame', target_id: 2, enabled: false, reason: 'OUT_OF_RANGE' };
    type Out = { message: { available_actions?: unknown } };
    const m = decode({ ...fx.frame, available_actions: [ok, { action_id: 'fly', enabled: true }] });
    expect((m as unknown as Out).message.available_actions).toEqual([ok]);
    expect((decode(fx.frame) as unknown as Out).message.available_actions).toBeUndefined();
  });
});

describe('unit states', () => {
  const frameWith = (state: string) => ({
    ...fx.frame,
    units: [{ id: 1, pos: [1, 2], hp: 5, mp: 0, state }],
  });

  it('decodes fleeing', () => {
    const m = (
      decode(frameWith('fleeing')) as unknown as { message: { units: { state: string }[] } }
    ).message;
    expect(m.units[0]!.state).toBe('fleeing');
  });

  it('treats an unknown state as idle instead of dropping the frame', () => {
    const m = (
      decode(frameWith('hovering')) as unknown as { message: { units: { state: string }[] } }
    ).message;
    expect(m.units[0]!.state).toBe('idle');
  });
});

describe('battle_delta (protocol/fixtures/battle/battle_delta.json)', () => {
  type Msg = { message: BattleMessage };

  it('decodes the fixture: units as tuples, cooldowns by slot, events like a frame', () => {
    const m = (decode(fx.delta) as Msg).message;
    if (m.kind !== 'battle_delta') throw new Error('kind');
    expect(m.battle_id).toBe(7);
    expect(m.tick).toBe(13);
    expect(m.units).toEqual([
      [0, 850, 800, 52, 10, 2],
      [1, 990, 800, 22, 0, 0],
    ]);
    expect(m.cd).toEqual([[1, [{ skill: 'bite', ticks: 2 }]]]);
    expect(m.events[0]).toMatchObject({ type: 'attacked', damage: 9, target_hp: 22 });
  });

  it('fills omitted units/cd/events with empty lists', () => {
    const m = (decode({ kind: 'battle_delta', battle_id: 7, tick: 14 }) as Msg).message;
    expect(m).toEqual({
      kind: 'battle_delta',
      battle_id: 7,
      tick: 14,
      units: [],
      cd: [],
      events: [],
    });
  });

  it('rejects a malformed delta whole instead of applying half of it', () => {
    const bad = [
      { ...fx.delta, units: [[0, 1, 2, 3, 4]] },
      { ...fx.delta, units: [[0, 1, 2, 3, 4, 'x']] },
      { ...fx.delta, cd: [[1]] },
      { ...fx.delta, tick: 'x' },
      { ...fx.delta, units: 'nope' },
    ];
    for (const b of bad) expect(decode(b).type).toBe('ignored');
  });

  it('a frame with state "withdrawn" keeps it', () => {
    const m = decode({
      ...fx.frame,
      units: [{ id: 1, pos: [1, 2], hp: 5, mp: 0, state: 'withdrawn' }],
    });
    expect(
      (m as unknown as { message: { units: { state: string }[] } }).message.units[0]!.state,
    ).toBe('withdrawn');
  });
});
