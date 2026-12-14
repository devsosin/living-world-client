import type { ActionDraft } from '@/domain/actions';
import type { PausedMove, Rest } from '@/domain/rest';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import { pauseFixtures as pause } from '../pause/fixtures';
import { restFixtures as fx } from './fixtures';

const decode = (m: unknown) => decodeServerMessage(JSON.stringify(m));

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

describe('server fixtures: rest (protocol/fixtures/rest)', () => {
  it('the snapshot rest is a Rest and a snapshot carrying it decodes', () => {
    const r: Rest = fx.snapshotRest;
    expect(r).toEqual({ place: 'field', started_at_seconds: 20000, full_at_seconds: 22400 });
    const snap = new MockWorld().snapshot();
    expect(decodeSnapshot({ ...snap, rest: r }).rest).toEqual(r);
    expect(() => decodeSnapshot({ ...snap, rest: { place: 'field' } })).toThrow();
  });

  it.each([
    ['started', fx.events.started, 'rest_started'],
    ['endedCompleted', fx.events.endedCompleted, 'rest_ended'],
    ['endedMoved', fx.events.endedMoved, 'rest_ended'],
  ])('%s decodes as a confirmed event', (_n, event, kind) => {
    expect(decode(event)).toMatchObject({ type: 'event', event: { kind } });
  });

  it('rest_ended carries why: completed or moved', () => {
    expect(fx.events.endedCompleted.payload.reason).toBe('completed');
    expect(fx.events.endedMoved.payload.reason).toBe('moved');
  });
});

describe('server fixtures: move continuation (protocol/fixtures/pause)', () => {
  it('paused_move is a PausedMove and a snapshot carrying it decodes', () => {
    const p: PausedMove = pause.snapshotPaused as PausedMove;
    expect(p.reason).toBe('defeat');
    const snap = new MockWorld().snapshot();
    expect(decodeSnapshot({ ...snap, paused_move: p }).paused_move).toEqual(p);
    expect(() => decodeSnapshot({ ...snap, paused_move: { reason: 'x' } })).toThrow();
  });

  it('move_paused and a resumed move_started decode as confirmed events', () => {
    expect(decode(pause.events.paused)).toMatchObject({
      type: 'event',
      event: { kind: 'move_paused', payload: { reason: 'low_hp', destination: 'north_forest' } },
    });
    expect(decode(pause.events.startedResumed)).toMatchObject({
      type: 'event',
      event: { kind: 'move_started', payload: { resumed: true } },
    });
  });

  it('the action fixtures are accepted request drafts', () => {
    expect(pause.actions.continueOff.continue_after_battle).toBe(false);
    expect(pause.actions.resume.action_id).toBe('resume_move');
  });
});

describe('mock rest', () => {
  it('is offered when HP is below the maximum; starts a rest whose HP rises per snapshot until full', () => {
    const { world, send, advance } = setup();
    expect(world.snapshot().available_actions).toContain('rest');
    const before = world.snapshot();
    expect(send({ action_id: fx.action.action_id as 'rest' })).toMatchObject({
      status: 200,
      body: { game_start_seconds: null, game_end_seconds: null, real_duration_seconds: 0 },
    });
    const resting = world.snapshot();
    expect(resting.rest).toMatchObject({ place: 'settlement' });
    expect(resting.rest!.full_at_seconds).toBeGreaterThan(resting.clock.game_time_seconds);
    expect(resting.available_actions).not.toContain('rest');
    expect(world.events.at(-1)).toMatchObject({ kind: 'rest_started' });

    advance(60);
    const mid = world.snapshot();
    expect(mid.character.hp).toBeGreaterThan(before.character.hp);
    expect(mid.character.hp).toBeLessThan(mid.character.stats.max_hp);

    advance(5000);
    const done = world.snapshot();
    expect(done.rest).toBeUndefined();
    expect(done.character.hp).toBe(done.character.stats.max_hp);
    expect(done.character.mp).toBe(done.character.stats.max_mp);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'rest_ended',
      payload: { reason: 'completed' },
    });
    expect(done.available_actions).not.toContain('rest');
  });

  it('is refused when already resting, full, or moving', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'rest' });
    expect(send({ action_id: 'rest' })).toMatchObject({
      status: 422,
      body: { code: 'INVALID_ACTION' },
    });
    advance(5000);
    expect(send({ action_id: 'rest' })).toMatchObject({
      status: 422,
      body: { code: 'INVALID_ACTION' },
    });
    expect(world.snapshot().rest).toBeUndefined();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(send({ action_id: 'rest' })).toMatchObject({ status: 422 });
  });

  it('setting out ends the rest as "moved"', () => {
    const { world, send } = setup();
    send({ action_id: 'rest' });
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(world.snapshot().rest).toBeUndefined();
    expect(world.events.map((e) => e.kind).slice(-2)).toEqual(['move_started', 'rest_ended']);
    expect(world.events.at(-1)).toMatchObject({ payload: { reason: 'moved' } });
  });
});

describe('mock continue_after_battle', () => {
  it('on (the default): a won battle continues the move with a resumed move_started', () => {
    const { world, send } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    expect(world.winBattle()).toBe(true);
    expect(world.snapshot().movement).not.toBeNull();
    expect(world.events.at(-1)).toMatchObject({ kind: 'move_started', payload: { resumed: true } });
  });

  it('off: the move stops where it is and nothing is offered to resume', () => {
    const { world, send } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 }, continue_after_battle: false });
    expect(world.winBattle()).toBe(true);
    const snap = world.snapshot();
    expect(snap.movement).toBeNull();
    expect(snap.paused_move).toBeUndefined();
    expect(snap.available_actions).not.toContain('resume_move');
  });
});

describe('mock paused move', () => {
  it('a stopped move shows paused_move, offers resume_move and rest, and resume_move carries on', () => {
    const { world, send } = setup();
    send({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(world.pauseMove('fled')).toBe(true);
    const snap = world.snapshot();
    expect(snap.movement).toBeNull();
    expect(snap.paused_move).toMatchObject({
      reason: 'fled',
      destination: 'north_forest',
      mode: 'walk',
    });
    expect(snap.available_actions).toEqual(expect.arrayContaining(['resume_move', 'rest']));
    expect(world.events.at(-1)).toMatchObject({ kind: 'move_paused', payload: { reason: 'fled' } });

    expect(send({ action_id: 'resume_move' })).toMatchObject({ status: 200 });
    const after = world.snapshot();
    expect(after.movement).not.toBeNull();
    expect(after.paused_move).toBeUndefined();
    expect(after.available_actions).not.toContain('resume_move');
    expect(send({ action_id: 'resume_move' })).toMatchObject({ status: 422 });
  });

  it('a defeat brings the character back to the gate', () => {
    const { world, send } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    world.pauseMove('defeat');
    expect(world.snapshot().character.position).toEqual({ type: 'at_node', location: 'gate' });
  });

  it('resting or a new move replaces the stopped move', () => {
    const { world, send } = setup();
    send({ action_id: 'move_to_point', target: { x: 36, y: 74 } });
    world.pauseMove('low_hp');
    send({ action_id: 'rest' });
    expect(world.snapshot().paused_move).toBeUndefined();
  });
});
