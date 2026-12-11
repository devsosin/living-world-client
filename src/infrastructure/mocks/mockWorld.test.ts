import type { ActionDraft } from '@/domain/actions';
import { MockWorld } from './mockWorld';

function setup(slotLimit?: number) {
  let t = 1_000_000;
  const world = new MockWorld({ now: () => t, slotLimit });
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    });
  const advance = (realSeconds: number) => (t += realSeconds * 1000);
  /** Walk to the forest (30 game minutes = 300 real seconds) and meet the wolf. */
  const toForest = () => {
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(300);
    return world.snapshot().encounter!;
  };
  return { world, send, advance, toForest };
}

describe('MockWorld', () => {
  it('starts at the gate with an empty army and no movement', () => {
    const { world } = setup();
    const s = world.snapshot();
    expect(s.army.units).toEqual([]);
    expect(s.character.position).toEqual({ type: 'at_node', location: 'gate' });
    expect(s.movement).toBeNull();
    expect(s.tactic).toBe('balanced');
    expect(s.available_actions).not.toContain('cancel_move');
  });

  it('moves with game time, then arrives and meets a wolf', () => {
    const { world, send, advance } = setup();
    const res = send({ action_id: 'move_to_location', target_id: 'north_forest' });
    const start = world.snapshot().clock.game_time_seconds;
    expect(res.body).toMatchObject({
      status: 'accepted',
      game_start_seconds: start,
      game_end_seconds: start + 1800,
      real_duration_seconds: 300,
    });

    advance(150);
    const mid = world.snapshot();
    expect(mid.movement).toMatchObject({
      route: 'gate_north_forest',
      from: 'gate',
      to: 'north_forest',
    });
    expect(mid.character.position).toMatchObject({ type: 'on_route', departed_at: start });
    expect(mid.available_actions).toEqual(['cancel_move', 'set_tactic']);

    advance(150);
    const end = world.snapshot();
    expect(end.character.position).toEqual({ type: 'at_node', location: 'north_forest' });
    expect(end.movement).toBeNull();
    expect(end.encounter).toMatchObject({ species: 'wolf', tameable: true });
    expect(world.events.map((e) => e.kind)).toEqual([
      'move_started',
      'move_completed',
      'encounter_started',
    ]);
    expect(world.events.every((e) => e.text.length > 0)).toBe(true);
  });

  it('cancel_move stops on the route (stopped_on_route) and emits move_cancelled { returned_to }', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(60);
    expect(send({ action_id: 'cancel_move' }).status).toBe(200);
    expect(world.snapshot().character.position).toEqual({
      type: 'stopped_on_route',
      route: 'gate_north_forest',
      from: 'gate',
      to: 'north_forest',
      traveled_seconds: 360,
    });
    expect(world.snapshot().movement).toBeNull();
    expect(world.events.at(-1)).toMatchObject({
      kind: 'move_cancelled',
      payload: { returned_to: 'gate' },
    });
    expect(send({ action_id: 'cancel_move' })).toMatchObject({
      status: 422,
      body: { code: 'NOT_MOVING' },
    });
  });

  it('rejects moves with the server error codes', () => {
    const { send } = setup();
    expect(send({ action_id: 'move_to_location', target_id: 'nowhere' })).toMatchObject({
      status: 404,
      body: { code: 'TARGET_NOT_FOUND' },
    });
    expect(send({ action_id: 'move_to_location', target_id: 'gray_gorge' })).toMatchObject({
      status: 422,
      body: { code: 'NOT_ADJACENT' },
    });
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(send({ action_id: 'move_to_location', target_id: 'gate' })).toMatchObject({
      status: 422,
      body: { code: 'ALREADY_MOVING' },
    });
  });

  it('enlists the encountered wolf (unit keeps the encounter id), then releases it', () => {
    const { world, send, toForest } = setup();
    const enc = toForest();
    expect(send({ action_id: 'enlist_unit', target_id: String(enc.id) }).status).toBe(200);
    const [unit] = world.snapshot().army.units;
    expect(unit).toMatchObject({ id: enc.id, kind: { type: 'captured_monster', species: 'wolf' } });
    expect(world.snapshot().encounter).toBeNull();
    expect(world.events.at(-1)).toMatchObject({ kind: 'unit_enlisted' });

    expect(send({ action_id: 'release_unit', target_id: String(enc.id) }).status).toBe(200);
    expect(world.snapshot().army.units).toEqual([]);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'state_changed',
      payload: { cause: { type: 'unit_released', unit_id: enc.id } },
    });
    expect(send({ action_id: 'release_unit', target_id: String(enc.id) })).toMatchObject({
      status: 404,
      body: { code: 'TARGET_NOT_FOUND' },
    });
  });

  it('a full army rejects enlisting with SQUAD_FULL', () => {
    const { world, send, advance, toForest } = setup(1);
    send({ action_id: 'enlist_unit', target_id: String(toForest().id) });
    send({ action_id: 'move_to_location', target_id: 'gate' });
    advance(300);
    const again = toForest();
    expect(send({ action_id: 'enlist_unit', target_id: String(again.id) })).toMatchObject({
      status: 422,
      body: { code: 'SQUAD_FULL' },
    });
    expect(world.snapshot().army.units).toHaveLength(1);
  });

  it('refuses to enlist a non-tameable orc scout', () => {
    const { send, advance, world } = setup();
    // gate -> north_forest -> gray_gorge (90 game minutes)
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(300);
    send({ action_id: 'move_to_location', target_id: 'gray_gorge' });
    advance(900);
    const enc = world.snapshot().encounter!;
    expect(enc).toMatchObject({ species: 'orc_scout', tameable: false });
    expect(send({ action_id: 'enlist_unit', target_id: String(enc.id) })).toMatchObject({
      status: 422,
      body: { code: 'INVALID_ACTION' },
    });
  });

  it('set_tactic and rest are state_changed events with a cause', () => {
    const { world, send } = setup();
    send({ action_id: 'set_tactic', target_id: 'attack' });
    expect(world.snapshot().tactic).toBe('attack');
    expect(world.events.at(-1)).toMatchObject({
      kind: 'state_changed',
      payload: { cause: { type: 'tactic_set', tactic: 'attack' } },
    });
    expect(send({ action_id: 'set_tactic', target_id: 'berserk' })).toMatchObject({
      status: 422,
      body: { code: 'INVALID_ACTION' },
    });

    expect(world.snapshot().character.hp).toBeLessThan(world.snapshot().character.stats.max_hp);
    send({ action_id: 'rest' });
    expect(world.snapshot().character.hp).toBe(world.snapshot().character.stats.max_hp);
    expect(world.events.at(-1)).toMatchObject({
      payload: { cause: { type: 'rested' } },
    });
  });

  it('bumps state_version only on confirmed changes', () => {
    const { world, send } = setup();
    const v = world.snapshot().state_version;
    send({ action_id: 'move_to_location', target_id: 'nowhere' });
    expect(world.snapshot().state_version).toBe(v);
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(world.snapshot().state_version).toBe(v + 1);
  });
});
