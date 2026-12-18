import { decodeSnapshot } from '@/infrastructure/http/decode';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { http, HttpResponse } from 'msw';
import { createHttpApi } from '@/infrastructure/http/api';
import { server } from '@/infrastructure/mocks/server';
import preview from './fixtures/server-stats/allocation_preview.json';
import { ERROR_STATUS } from '@/domain/actions';
import character from './fixtures/server-stats/character_stats.json';
import gained from './fixtures/server-stats/event_stat_points_gained.json';
import allocated from './fixtures/server-stats/event_stat_allocated.json';
import action from './fixtures/server-stats/action_allocate_stat.json';
import inBattle from './fixtures/server-stats/rejected_in_battle.json';
import noPoints from './fixtures/server-stats/rejected_no_unspent_points.json';

/** Copies of the server's `crates/protocol/fixtures/stats/` (develop + #391 #392 #393): the contract the client must read. */
describe('server stats contract fixtures', () => {
  it('the character fixture decodes with base_stats, unspent_points and attributes with parts', () => {
    const body = JSON.parse(JSON.stringify(new MockWorld().snapshot())) as { character: unknown };
    body.character = character;
    const c = decodeSnapshot(body).character;
    expect(c.base_stats?.map((s) => s.id)).toEqual(['str', 'vit', 'agi', 'int']);
    for (const s of c.base_stats ?? []) {
      // `total` also holds training and hidden 단련; the difference is not a line anywhere.
      expect(s.total).toBeGreaterThanOrEqual(s.base + s.growth + s.allocated);
      expect(s).not.toHaveProperty('trained');
    }
    expect(c.unspent_points).toBe(3);
    expect(c.attributes).toHaveLength(6);
    for (const a of c.attributes ?? []) {
      expect(a.parts.reduce((n, p) => n + p.value, 0)).toBe(a.value);
    }
    expect(c.stats.attack).toBe(15);
    expect(c.effective_stats?.attack).toBe(17);
  });

  it('the stat events decode and carry no `amount` on stat_allocated', () => {
    expect(decodeEvent(gained)).toMatchObject({
      kind: 'stat_points_gained',
      payload: { points: 2, unspent_points: 5 },
    });
    const event = decodeEvent(allocated);
    expect(event).toMatchObject({ kind: 'stat_allocated', payload: { stat: 'str' } });
    expect(event?.payload).not.toHaveProperty('amount');
  });

  it('the action sends one point (no amount) and the error codes map to 422', () => {
    expect(action).not.toHaveProperty('amount');
    expect(ERROR_STATUS[noPoints.code as keyof typeof ERROR_STATUS]).toBe(422);
    expect(ERROR_STATUS[inBattle.code as keyof typeof ERROR_STATUS]).toBe(422);
  });

  it('allocation_preview is read from GET /allocation_preview as the server sends it', async () => {
    server.use(
      http.get('/api/worlds/:worldId/allocation_preview', () => HttpResponse.json(preview)),
    );
    const res = await createHttpApi('dev').getAllocationPreview();
    expect(res).toEqual(preview);
    expect(res.stats.map((s) => s.stat)).toEqual(['str', 'vit', 'agi', 'int']);
  });
});
