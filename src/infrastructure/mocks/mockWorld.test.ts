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
  /** Walk to the forest (10 km at 4 km/h = 9000 game s = 1500 real s) and meet the wolf. */
  const toForest = () => {
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(1500);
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
      game_end_seconds: start + 9000,
      real_duration_seconds: 1500,
    });

    advance(750);
    const mid = world.snapshot();
    expect(mid.movement).toMatchObject({
      route: 'gate_north_forest',
      from: 'gate',
      to: 'north_forest',
      progress: 0.5,
      point: { x: 30, y: 65 },
      path: { total_seconds: 9000, segments: [{ seconds: 9000 }] },
    });
    expect(mid.character.position).toMatchObject({ type: 'on_route', departed_at: start });
    expect(mid.available_actions).toEqual(['cancel_move', 'set_move_mode', 'set_tactic']);

    advance(750);
    const end = world.snapshot();
    expect(end.character.position).toEqual({ type: 'at_node', location: 'north_forest' });
    expect(end.movement).toBeNull();
    expect(end.encounter).toMatchObject({ species: 'wolf', tameable: true });
    // Travel narration (no state_version bump) is covered in nearbyContract.test.ts.
    const confirmed = world.events.filter((e) => e.kind !== 'narration');
    expect(confirmed.map((e) => e.kind)).toEqual([
      'move_started',
      'move_completed',
      'encounter_started',
    ]);
    expect(confirmed[1]).toMatchObject({ payload: { location: 'north_forest' } });
    expect(world.events.every((e) => e.text.length > 0)).toBe(true);
  });

  it('cancel_move stops on the path (at_point) and emits move_cancelled { point }', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(60);
    expect(send({ action_id: 'cancel_move' }).status).toBe(200);
    expect(world.snapshot().character.position).toEqual({
      type: 'at_point',
      point: { x: 30, y: 69.6 },
    });
    expect(world.snapshot().movement).toBeNull();
    expect(world.events.at(-1)).toMatchObject({
      kind: 'move_cancelled',
      payload: { point: { x: 30, y: 69.6 } },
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

  it('auto-enlists a capture while a slot is free, with the unit_enlisted event', () => {
    const { world, toForest } = setup();
    toForest();
    expect(world.captureEncounter()).toBe(true);
    const snap = world.snapshot();
    expect(snap.army.units).toHaveLength(1);
    expect(snap.army.units[0]).toMatchObject({
      kind: { type: 'captured_monster', species: 'wolf' },
    });
    expect(snap.pending_tamed.units).toEqual([]);
    expect(snap.encounter).toBeNull();
    expect(world.events.at(-1)).toMatchObject({ kind: 'unit_enlisted' });
  });

  it('keeps a capture pending when the army is full and offers replace, not enlist', () => {
    const { world, toForest } = setup(0);
    toForest();
    world.captureEncounter();
    const snap = world.snapshot();
    expect(snap.army.units).toEqual([]);
    expect(snap.pending_tamed.units).toHaveLength(1);
    expect(snap.available_actions).toEqual(
      expect.arrayContaining(['replace_unit', 'release_unit']),
    );
    expect(snap.available_actions).not.toContain('enlist_unit');
    expect(world.events.at(-1)).toMatchObject({
      kind: 'state_changed',
      payload: { cause: { type: 'tamed_pending', unit_id: snap.pending_tamed.units[0]!.id } },
    });
  });

  it('enlists a pending capture once there is room; SQUAD_FULL while full', () => {
    const { world, send, toForest } = setup(1);
    toForest();
    world.captureEncounter(); // fills the only slot
    world.settleTamed([{ id: 2, species: 'wolf', hp: 10, max_hp: 40 }]); // waits
    const [waiting] = world.snapshot().pending_tamed.units;
    expect(send({ action_id: 'enlist_unit', target_id: String(waiting!.id) })).toMatchObject({
      status: 422,
      body: { code: 'SQUAD_FULL' },
    });
    const [member] = world.snapshot().army.units;
    send({ action_id: 'release_unit', target_id: String(member!.id) });
    expect(send({ action_id: 'enlist_unit', target_id: String(waiting!.id) }).status).toBe(200);
    expect(world.snapshot().army.units.map((u) => u.id)).toEqual([waiting!.id]);
    expect(world.snapshot().pending_tamed.units).toEqual([]);
  });

  it('replace_unit swaps a pending capture with the chosen army unit', () => {
    const { world, send } = setup(1);
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    world.settleTamed([{ id: 2, species: 'wolf', hp: 5, max_hp: 40 }]);
    const [member] = world.snapshot().army.units;
    const [waiting] = world.snapshot().pending_tamed.units;
    const missing = send({
      action_id: 'replace_unit',
      target_id: String(waiting!.id),
      replace_target_id: '9999',
    });
    expect(missing).toMatchObject({ status: 404, body: { code: 'TARGET_NOT_FOUND' } });
    const ok = send({
      action_id: 'replace_unit',
      target_id: String(waiting!.id),
      replace_target_id: String(member!.id),
    });
    expect(ok.status).toBe(200);
    expect(world.snapshot().army.units.map((u) => u.id)).toEqual([waiting!.id]);
    expect(world.snapshot().pending_tamed.units).toEqual([]);
    expect(world.events.at(-2)).toMatchObject({
      payload: { cause: { type: 'unit_released', unit_id: member!.id } },
    });
    expect(world.events.at(-1)).toMatchObject({ kind: 'unit_enlisted' });
  });

  it('releases a pending capture', () => {
    const { world, send } = setup(0);
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    const [waiting] = world.snapshot().pending_tamed.units;
    expect(send({ action_id: 'release_unit', target_id: String(waiting!.id) }).status).toBe(200);
    expect(world.snapshot().pending_tamed.units).toEqual([]);
    expect(send({ action_id: 'release_unit', target_id: String(waiting!.id) })).toMatchObject({
      status: 404,
      body: { code: 'TARGET_NOT_FOUND' },
    });
  });

  it('a 4th waiting capture auto-releases the oldest with pending_auto_released', () => {
    const { world } = setup(0);
    for (let i = 1; i <= 4; i++) {
      world.settleTamed([{ id: i, species: 'wolf', hp: 40, max_hp: 40 }]);
    }
    const ids = world.snapshot().pending_tamed.units.map((u) => u.id);
    expect(ids).toHaveLength(3);
    const first = world.events.find((e) => e.kind === 'state_changed')!;
    const firstId = (first.payload as { cause: { unit_id: number } }).cause.unit_id;
    expect(ids).not.toContain(firstId);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'state_changed',
      payload: { cause: { type: 'pending_auto_released', unit_id: firstId } },
    });
  });

  it('does not block moves while captures wait', () => {
    const { world, send } = setup(0);
    world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
    expect(send({ action_id: 'move_to_location', target_id: 'north_forest' }).status).toBe(200);
  });

  it('does not capture a non-tameable orc scout', () => {
    const { send, advance, world } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(1500);
    send({ action_id: 'move_to_location', target_id: 'gray_gorge' });
    advance(900);
    expect(world.snapshot().encounter).toMatchObject({ species: 'orc_scout', tameable: false });
    expect(world.captureEncounter()).toBe(false);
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
