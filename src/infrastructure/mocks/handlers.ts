import { http, HttpResponse } from 'msw';
import type { ActionRequest } from '@/domain/actions';
import { MockWorld } from './mockWorld';

/** Shared mock world for the default handlers; tests reset it between cases. */
export const mockWorld = new MockWorld();

const isActionRequest = (b: unknown): b is ActionRequest =>
  typeof b === 'object' &&
  b !== null &&
  typeof (b as ActionRequest).action_id === 'string' &&
  typeof (b as ActionRequest).expected_state_version === 'number' &&
  typeof (b as ActionRequest).idempotency_key === 'string';

export function createHandlers(world: MockWorld) {
  return [
    http.get('/api/health', () => HttpResponse.json({ ok: true })),
    http.get('/api/worlds/:worldId/snapshot', () => HttpResponse.json(world.snapshot())),
    http.post('/api/worlds/:worldId/actions', async ({ request }) => {
      const body: unknown = await request.json().catch(() => null);
      if (!isActionRequest(body)) {
        return HttpResponse.json(
          {
            status: 'rejected',
            code: 'INVALID_ACTION',
            message: '잘못된 요청 본문',
            state_version: world.snapshot().state_version,
          },
          { status: 422 },
        );
      }
      const { status, body: out } = world.submit(body);
      return HttpResponse.json(out, { status });
    }),
  ];
}

export const handlers = createHandlers(mockWorld);
