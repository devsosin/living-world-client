import { http, HttpResponse } from 'msw';
import { ApiError } from '@/application/errors';
import type { Movement } from '@/domain/movement';
import { sampleAt } from '@/domain/path';
import ok from '@/infrastructure/mocks/path/fixtures/path_preview_ok.json';
import unreachable from '@/infrastructure/mocks/path/fixtures/path_preview_unreachable.json';
import polyline from '@/infrastructure/mocks/path/fixtures/movement_polyline.json';
import cancelled from '@/infrastructure/mocks/path/fixtures/event_move_cancelled_point.json';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { createHttpApi } from './api';

// Fixtures are copied from server `crates/protocol/fixtures/path/` (server PR #43).
describe('path contract (server fixtures)', () => {
  it('previewPath returns the server path and sends x/y as query', async () => {
    let url = '';
    server.use(
      http.get('/api/worlds/:worldId/path_preview', ({ request }) => {
        url = request.url;
        return HttpResponse.json(ok);
      }),
    );
    const res = await createHttpApi('dev').previewPath({ x: 62.5, y: 41 });
    expect(new URL(url).searchParams.get('x')).toBe('62.5');
    expect(new URL(url).searchParams.get('y')).toBe('41');
    expect(res.path.total_seconds).toBe(21400);
    expect(res.state_version).toBe(1248);
  });

  it('previewPath turns the 422 rejection into ApiError UNREACHABLE with the reason', async () => {
    server.use(
      http.get('/api/worlds/:worldId/path_preview', () =>
        HttpResponse.json(unreachable, { status: 422 }),
      ),
    );
    const err = await createHttpApi('dev')
      .previewPath({ x: 1, y: 1 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'UNREACHABLE', status: 422, message: '목적지에 갈 수 없다' });
  });

  it('rejects a preview whose legs do not match its points', async () => {
    server.use(
      http.get('/api/worlds/:worldId/path_preview', () =>
        HttpResponse.json({ ...ok, path: { ...ok.path, segments: [] } }),
      ),
    );
    await expect(createHttpApi('dev').previewPath({ x: 1, y: 1 })).rejects.toThrow(/legs/);
  });

  it('a point movement has no route/from/to and its path samples from the clock', () => {
    const movement = polyline as unknown as Movement;
    expect(movement.route).toBeUndefined();
    expect(sampleAt(movement.path!, 0)).toEqual({ x: 50, y: 50 });
    expect(sampleAt(movement.path!, movement.path!.total_seconds)).toEqual({ x: 62.5, y: 41 });
  });

  it('move_cancelled carries the stop point', () => {
    expect(cancelled.payload.point).toEqual({ x: 53, y: 50 });
  });
});

describe('snapshot movement (server PR #44)', () => {
  const snapshotWith = (movement: unknown) =>
    HttpResponse.json({ ...mockWorld.snapshot(), movement });

  it('requires movement.path when a move is in progress', async () => {
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => snapshotWith({ started_at_seconds: 1 })),
    );
    await expect(createHttpApi('dev').getSnapshot()).rejects.toThrow(/movement\.path/);
  });

  it('accepts a point move with no route/from/to and an on_path position', async () => {
    const m = polyline as unknown as Movement;
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => {
        const s = mockWorld.snapshot();
        return HttpResponse.json({
          ...s,
          character: {
            ...s.character,
            position: { type: 'on_path', departed_at: 1000, to: { x: 62.5, y: 41 } },
          },
          movement: m,
        });
      }),
    );
    const snap = await createHttpApi('dev').getSnapshot();
    expect(snap.character.position.type).toBe('on_path');
    expect(snap.movement?.route).toBeUndefined();
  });
});
