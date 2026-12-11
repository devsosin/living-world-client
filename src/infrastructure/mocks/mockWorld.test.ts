import type { ActionDraft } from '@/domain/actions';
import { MockWorld } from './mockWorld';

function setup(slotCapacity?: number) {
  let t = 1_000_000;
  const world = new MockWorld({ now: () => t, slotCapacity });
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    });
  return { world, send, advance: (realSeconds: number) => (t += realSeconds * 1000) };
}

describe('MockWorld', () => {
  it('moves along the route with time, then arrives and meets a wolf', () => {
    const { world, send, advance } = setup();
    const res = send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(res.body).toMatchObject({ status: 'accepted', real_duration_seconds: 300 });

    advance(150);
    const mid = world.snapshot();
    expect(mid.character.position).toEqual({
      kind: 'edge',
      route_id: 'town_forest',
      progress: 0.5,
    });
    expect(mid.available_actions).toEqual(['inspect_map', 'cancel_move']);

    advance(150);
    const end = world.snapshot();
    expect(end.character.position).toEqual({ kind: 'node', location_id: 'north_forest' });
    expect(end.movement).toBeNull();
    expect(end.encounter).toMatchObject({ species_id: 'wolf', tameable: true });
    expect(world.events.map((e) => e.kind)).toEqual([
      'move_started',
      'move_arrived',
      'encounter_started',
    ]);
  });

  it('cancel_move stops at the interpolated position on the route', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(75); // quarter of the 300 s trip
    expect(send({ action_id: 'cancel_move' }).status).toBe(200);
    const snap = world.snapshot();
    expect(snap.character.position).toEqual({
      kind: 'edge',
      route_id: 'town_forest',
      progress: 0.25,
    });
    expect(snap.movement).toBeNull();
    expect(world.events.at(-1)).toMatchObject({
      kind: 'move_cancelled',
      payload: { position: { kind: 'edge', route_id: 'town_forest', progress: 0.25 } },
    });
    advance(600); // stays put: no arrival, no encounter
    expect(world.snapshot().character.position).toMatchObject({ kind: 'edge', progress: 0.25 });
    expect(send({ action_id: 'cancel_move' })).toMatchObject({
      status: 422,
      body: { code: 'NOT_MOVING' },
    });
  });

  it('after stopping mid-route it can continue to either end of that route', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(75);
    send({ action_id: 'cancel_move' });
    expect(send({ action_id: 'move_to_location', target_id: 'gray_pass' })).toMatchObject({
      status: 422,
      body: { code: 'NOT_ADJACENT' },
    });

    // Back toward the start: 25% of the route = 75 real seconds, progress runs 0.25 -> 0.
    const back = send({ action_id: 'move_to_location', target_id: 'start_town' });
    expect(back.body).toMatchObject({ status: 'accepted', real_duration_seconds: 75 });
    advance(37.5);
    expect(world.snapshot().character.position).toEqual({
      kind: 'edge',
      route_id: 'town_forest',
      progress: 0.125,
    });
    advance(37.5);
    expect(world.snapshot().character.position).toEqual({
      kind: 'node',
      location_id: 'start_town',
    });
    expect(world.snapshot().encounter).toBeNull();
  });

  it('joins the encountered wolf to the squad; a full squad rejects', () => {
    const { world, send, advance } = setup(1);
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(300);
    const enc = world.snapshot().encounter!;
    expect(send({ action_id: 'join_squad', target_id: enc.id }).status).toBe(200);
    expect(world.snapshot().squad.units).toHaveLength(1);

    // Back to town and again to the forest: a new wolf, but the only slot is taken.
    send({ action_id: 'move_to_location', target_id: 'start_town' });
    advance(300);
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    advance(300);
    const again = world.snapshot().encounter!;
    expect(send({ action_id: 'join_squad', target_id: again.id })).toMatchObject({
      status: 422,
      body: { code: 'SQUAD_FULL' },
    });
  });

  it('bumps state_version only on confirmed changes', () => {
    const { world, send } = setup();
    const v = world.snapshot().state_version;
    send({ action_id: 'inspect_map' });
    expect(world.snapshot().state_version).toBe(v);
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(world.snapshot().state_version).toBe(v + 1);
  });
});
