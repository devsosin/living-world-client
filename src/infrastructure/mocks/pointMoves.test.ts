import type { ActionDraft } from '@/domain/actions';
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

describe('mock path preview and move_to_point', () => {
  it('previews read-only: same state_version, no movement, same position', () => {
    const { world } = setup();
    const before = world.snapshot();
    const res = world.previewPath({ x: 30, y: 60 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', path: { mode: 'walk' } });
    const after = world.snapshot();
    expect(after.state_version).toBe(before.state_version);
    expect(after.movement).toBeNull();
    expect(world.events).toHaveLength(0);
  });

  it('answers UNREACHABLE (422) for water and INVALID_ACTION off the map', () => {
    const { world } = setup();
    expect(world.previewPath({ x: 60, y: 50 })).toMatchObject({
      status: 422,
      body: { status: 'rejected', code: 'UNREACHABLE' },
    });
    expect(world.previewPath({ x: 500, y: 5 })).toMatchObject({
      status: 422,
      body: { code: 'INVALID_ACTION' },
    });
    const { send } = setup();
    expect(send({ action_id: 'move_to_point', target: { x: 60, y: 50 } })).toMatchObject({
      status: 422,
      body: { code: 'UNREACHABLE' },
    });
  });

  it('starts a point move that follows the path with game time and arrives on a point', () => {
    const { world, send, advance } = setup();
    const res = send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    expect(res.body).toMatchObject({ status: 'accepted' });
    const s0 = world.snapshot();
    const { path } = s0.movement!;
    expect(path).toBeDefined();
    expect(s0.available_actions.filter((a) => !a.startsWith('party_'))).toEqual([
      'cancel_move',
      'set_move_mode',
      'set_tactic',
      'set_formation',
      'allocate_stat',
    ]);
    advance(path!.total_seconds / 6 / 2);
    const mid = world.snapshot().movement!;
    expect(mid.progress).toBeGreaterThan(0.4);
    expect(mid.progress).toBeLessThan(0.6);
    advance(path!.total_seconds / 6);
    const done = world.snapshot();
    expect(done.movement).toBeNull();
    expect(done.character.position).toEqual({ type: 'at_point', point: { x: 36, y: 74 } });
    const confirmed = world.events.filter((e) => e.kind !== 'narration');
    expect(confirmed.map((e) => e.kind)).toEqual(['move_started', 'move_completed']);
    expect(confirmed[1]).toMatchObject({ payload: { point: { x: 36, y: 74 } } });
  });

  it('cancel stops on the path with the stop point in the event', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    advance(world.snapshot().movement!.path!.total_seconds / 6 / 2);
    expect(send({ action_id: 'cancel_move' }).body).toMatchObject({ status: 'accepted' });
    const s = world.snapshot();
    expect(s.movement).toBeNull();
    expect(s.character.position.type).toBe('at_point');
    const ev = world.events.at(-1)!;
    expect(ev.kind).toBe('move_cancelled');
    expect(ev).toMatchObject({
      payload: { point: expect.objectContaining({ x: expect.any(Number) }) },
    });
  });

  it('stops at the point of an encounter check made in the forest', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_point', target: { x: 30, y: 30 } });
    advance(world.snapshot().movement!.path!.total_seconds / 6 + 5);
    const s = world.snapshot();
    expect(s.encounter).not.toBeNull();
    expect(s.movement).toBeNull();
    expect(s.character.position.type).toBe('at_point');
    const ev = world.events.find((e) => e.kind === 'encounter_started')!;
    expect(ev).toMatchObject({ payload: { point: expect.any(Object) } });
    expect(world.events.some((e) => e.kind === 'move_completed')).toBe(false);
  });

  it('a re-target while moving starts from the marker: one move_started{redirected}, no cancel, empty text', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    advance(world.snapshot().movement!.path!.total_seconds / 6 / 2);
    const here = world.snapshot().movement!.point!;
    const before = world.events.length;
    expect(send({ action_id: 'move_to_point', target: { x: 30, y: 60 } }).status).toBe(200);
    const added = world.events.slice(before);
    expect(added.map((e) => e.kind)).toEqual(['move_started']);
    expect(added[0]).toMatchObject({ text: '', payload: { redirected: true } });
    const m = world.snapshot().movement!;
    expect(m.path!.points[0]).toEqual(here);
    expect(m.path!.points.at(-1)).toEqual({ x: 30, y: 60 });
    // the preview works while moving too
    expect(world.previewPath({ x: 30, y: 60 }).status).toBe(200);
  });
});
