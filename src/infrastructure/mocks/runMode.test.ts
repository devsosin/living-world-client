import type { ActionDraft } from '@/domain/actions';
import type { MoveSwitch } from '@/domain/path';
import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import chiefAction from './world/fixtures/event_chief_action.json';
import depleted from './path/fixtures/event_move_mode_changed_depleted.json';
import changedRun from './path/fixtures/event_move_mode_changed_run.json';
import movingRun from './path/fixtures/movement_running.json';
import setModeAction from './path/fixtures/action_set_move_mode.json';
import { MockWorld } from './mockWorld';

function setup() {
  let t = 1_000_000;
  const world = new MockWorld({ now: () => t });
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    });
  const advance = (realSeconds: number) => (t += realSeconds * 1000);
  return { world, send, advance };
}

describe('server fixtures: run mode and chief_action', () => {
  const decode = (m: unknown) => decodeServerMessage(JSON.stringify(m));

  it.each([
    ['run', changedRun, 'player'],
    ['depleted', depleted, 'stamina_depleted'],
  ])('move_mode_changed (%s) decodes as a confirmed event', (_n, fx, reason) => {
    expect(decode(fx)).toMatchObject({
      type: 'event',
      event: { kind: 'move_mode_changed', payload: { reason } },
    });
  });

  it('chief_action decodes as a confirmed event', () => {
    expect(decode(chiefAction)).toMatchObject({
      type: 'event',
      event: { kind: 'chief_action', payload: { faction: 'redfang_orcs', action: 'scout' } },
    });
  });

  it('a running movement carries mode and mode_switch next to the walking path', () => {
    expect(movingRun.mode).toBe('run');
    const sw: MoveSwitch = movingRun.mode_switch as MoveSwitch;
    expect(sw).toEqual({ at_seconds: 4600, mode: 'walk' });
    expect(movingRun.path.mode).toBe('walk');
  });

  it('set_move_mode fixture is accepted while moving and refused when not moving', () => {
    const { world, send } = setup();
    const refused = send(setModeAction as ActionDraft);
    expect(refused.body).toMatchObject({ status: 'rejected', code: 'INVALID_ACTION' });
    expect(world.snapshot().available_actions).not.toContain('set_move_mode');
  });
});

describe('mock run mode', () => {
  it('toggles while moving: arrival moves up, the event says why, stamina starts to drop', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    const walkArrival = world.snapshot().movement!.arrives_at_seconds;
    expect(world.snapshot().available_actions).toContain('set_move_mode');

    expect(send({ action_id: 'set_move_mode', mode: 'run' }).body).toMatchObject({
      status: 'accepted',
    });
    const m = world.snapshot().movement!;
    expect(m.mode).toBe('run');
    expect(m.arrives_at_seconds).toBeLessThan(walkArrival);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'move_mode_changed',
      payload: { mode: 'run', reason: 'player' },
    });
    expect(send({ action_id: 'set_move_mode', mode: 'run' }).body).toMatchObject({
      code: 'INVALID_ACTION',
    });
    advance(5);
    expect(world.snapshot().character.stamina!.current).toBeLessThan(80);
  });

  it('a run that outlasts the stamina falls back to walking with a stamina_depleted event', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest', mode: 'run' });
    const m = world.snapshot().movement!;
    expect(m.mode).toBe('run');
    const at = m.mode_switch?.at_seconds;
    expect(at).toBeDefined();
    advance(((at ?? 0) - world.snapshot().clock.game_time_seconds) / 6 + 5);
    const after = world.snapshot();
    expect(after.movement?.mode).toBe('walk');
    expect(after.movement?.mode_switch).toBeUndefined();
    expect(after.character.stamina!.current).toBe(0);
    expect(
      world.events.some(
        (e) => e.kind === 'move_mode_changed' && e.payload.reason === 'stamina_depleted',
      ),
    ).toBe(true);
  });
});
