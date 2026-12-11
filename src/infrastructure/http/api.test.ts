import { http, HttpResponse } from 'msw';
import { ApiError } from '@/application/errors';
import { server } from '@/infrastructure/mocks/server';
import { createHttpApi } from './api';

const api = createHttpApi('dev');

describe('httpApi', () => {
  it('reads the snapshot: empty squad, on the start node, no movement', async () => {
    const s = await api.getSnapshot();
    expect(s.squad).toMatchObject({ slot_capacity: 8, units: [] });
    expect(s.character.position).toEqual({ kind: 'node', location_id: 'start_town' });
    expect(s.movement).toBeNull();
    expect(s.clock.time_scale).toBe(6);
  });

  it('sends expected_state_version and a generated idempotency_key', async () => {
    let body: Record<string, unknown> = {};
    server.use(
      http.post('/api/worlds/dev/actions', async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          status: 'accepted',
          action_job_id: 'j',
          game_start_s: null,
          game_end_s: null,
          real_duration_seconds: 0,
          state_version: 2,
          available_actions: [],
        });
      }),
    );
    await api.submitAction({ action_id: 'move_to_location', target_id: 'north_forest' }, 7);
    expect(body).toMatchObject({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: 7,
    });
    expect(body.idempotency_key).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('uses a caller-supplied idempotency key', async () => {
    const s = await api.getSnapshot();
    const draft = { action_id: 'inspect_map' } as const;
    const a = await api.submitAction(draft, s.state_version, 'k1');
    const b = await api.submitAction(draft, s.state_version, 'k1');
    expect(b).toEqual(a);
  });

  it('turns a stale version into ApiError 409 with code and latest state_version', async () => {
    const err = await api.submitAction({ action_id: 'inspect_map' }, 999).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 409,
      code: 'STALE_STATE_VERSION',
      stateVersion: 1,
      isStale: true,
    });
  });

  it.each([
    [422, 'NOT_ADJACENT', { action_id: 'move_to_location', target_id: 'gray_pass' }],
    [404, 'TARGET_NOT_FOUND', { action_id: 'move_to_location', target_id: 'nowhere' }],
    [422, 'NOT_MOVING', { action_id: 'cancel_move' }],
  ] as const)('maps %i %s from the server', async (status, code, draft) => {
    const err = await api.submitAction(draft, 1).catch((e: unknown) => e);
    expect(err).toMatchObject({ status, code, isStale: false });
  });

  it('rejects the same key with a different request (422)', async () => {
    await api.submitAction({ action_id: 'inspect_map' }, 1, 'dup');
    const err = await api
      .submitAction({ action_id: 'cancel_move' }, 1, 'dup')
      .catch((e: unknown) => e);
    expect(err).toMatchObject({ status: 422, code: 'IDEMPOTENCY_KEY_CONFLICT' });
  });

  it('falls back to status text when the error body is not the rejected shape', async () => {
    server.use(
      http.get('/api/worlds/dev/snapshot', () => new HttpResponse('boom', { status: 500 })),
    );
    const err = await api.getSnapshot().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 500, code: null });
  });

  it('refuses a malformed snapshot at the boundary', async () => {
    server.use(http.get('/api/worlds/dev/snapshot', () => HttpResponse.json({ seq: 1 })));
    await expect(api.getSnapshot()).rejects.toThrow(/Unexpected server response/);
  });
});
