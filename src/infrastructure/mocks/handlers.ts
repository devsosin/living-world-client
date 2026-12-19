import { http, HttpResponse } from 'msw';
import type { ActionRequest } from '@/domain/actions';
import type { BattleInputDraft } from '@/domain/battle';
import { createAccountHandlers, mockAccounts, type MockAccounts } from './accounts';
import { createChatHandlers } from './chat';
import { createAdminHandlers, MockAdmin, mockAdmin } from './admin';
import { BattleRegistry } from './battle/BattleRegistry';
import { MockWorld } from './mockWorld';
import { MOCK_JOINT_REPLAY_BATTLE_ID, mockBattleRecords, mockReplay } from './replay';
import { mockCodexIndex, mockCodexTable } from './codex';

/** Shared mock world for the default handlers; tests reset it between cases. */
export const mockWorld = new MockWorld();
/** Running mock battles; `BattleStream` users register their `MockBattle` here. */
export const mockBattles = new BattleRegistry();

const isActionRequest = (b: unknown): b is ActionRequest =>
  typeof b === 'object' &&
  b !== null &&
  typeof (b as ActionRequest).action_id === 'string' &&
  typeof (b as ActionRequest).expected_state_version === 'number' &&
  typeof (b as ActionRequest).idempotency_key === 'string';

const worldPaused = (stateVersion: number) =>
  HttpResponse.json(
    {
      status: 'rejected',
      code: 'WORLD_PAUSED',
      message: '세계가 멈춰 있다.',
      state_version: stateVersion,
    },
    { status: 422 },
  );

/** A battle input is the same endpoint with a numeric `battle_id` (server PR #24). */
const isBattleInput = (b: unknown): b is BattleInputDraft & { battle_id: number } =>
  typeof b === 'object' &&
  b !== null &&
  typeof (b as { battle_id?: unknown }).battle_id === 'number' &&
  typeof (b as { action_id?: unknown }).action_id === 'string';

export function createHandlers(
  world: MockWorld,
  battles: BattleRegistry = mockBattles,
  admin: MockAdmin = mockAdmin,
  accounts: MockAccounts = mockAccounts,
) {
  return [
    http.get('/api/health', () => HttpResponse.json({ ok: true })),
    http.get('/api/ai/status', () => HttpResponse.json(world.aiStatus())),
    ...createAdminHandlers(admin),
    ...createAccountHandlers(accounts),
    ...createChatHandlers(admin.chat, () => admin.paused),
    http.get('/api/characters/:characterId/battles', () =>
      HttpResponse.json({ battles: mockBattleRecords(), current_rule_version: 1 }),
    ),
    http.get('/api/battles/:battleId/replay', ({ params }) => {
      const id = Number(params.battleId);
      const record = mockBattleRecords().find((r) => r.battle_id === id);
      if (!record)
        return HttpResponse.json({ code: 'NOT_FOUND', message: 'no record' }, { status: 404 });
      // Plain JSON stands in for the server's zstd body; the client reads both.
      return new HttpResponse(
        JSON.stringify(mockReplay(record.ticks, id === MOCK_JOINT_REPLAY_BATTLE_ID)),
        {
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Format-Version': String(record.format_version),
            'X-Rule-Outdated': String(record.rule_outdated),
            'X-Current-Rule-Version': '1',
          },
        },
      );
    }),
    http.get('/api/codex', () => HttpResponse.json(mockCodexIndex(world.snapshot()))),
    http.get('/api/codex/:table', ({ params }) => {
      const body = mockCodexTable(world.snapshot(), String(params.table));
      return body
        ? HttpResponse.json(body)
        : HttpResponse.json({ code: 'NOT_FOUND', message: 'unknown table' }, { status: 404 });
    }),
    http.get('/api/worlds/:worldId/snapshot', () =>
      HttpResponse.json({ ...world.snapshot(), clock_running: !admin.paused }),
    ),
    http.get('/api/worlds/:worldId/events', ({ request }) => {
      const q = new URL(request.url).searchParams;
      const limit = Math.min(200, Math.max(1, Number(q.get('limit') ?? 50) || 50));
      const before = q.has('before_seq') ? Number(q.get('before_seq')) : Infinity;
      const older = world.events.filter((e) => e.seq < before).reverse();
      const events = older.slice(0, limit);
      return HttpResponse.json({
        events,
        next_before_seq: older.length > limit ? (events.at(-1)?.seq ?? null) : null,
        state_version: world.snapshot().state_version,
      });
    }),
    http.get('/api/worlds/:worldId/allocation_preview', () =>
      HttpResponse.json(world.allocationPreview()),
    ),
    http.get('/api/worlds/:worldId/path_preview', ({ request }) => {
      const q = new URL(request.url).searchParams;
      const x = q.get('x');
      const y = q.get('y');
      const target = x !== null && y !== null ? { x: Number(x), y: Number(y) } : undefined;
      const { status, body } = world.previewPath(target, q.get('mode') === 'run' ? 'run' : 'walk');
      return HttpResponse.json(body, { status });
    }),
    http.post('/api/worlds/:worldId/actions', async ({ request }) => {
      if (admin.paused) return worldPaused(world.snapshot().state_version);
      const body: unknown = await request.json().catch(() => null);
      if (isBattleInput(body)) {
        const { status, body: out } = battles.submit(body.battle_id, body);
        return HttpResponse.json(out, { status });
      }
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
