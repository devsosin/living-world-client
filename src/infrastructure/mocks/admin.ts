import { http, HttpResponse } from 'msw';
import type {
  AdminLogEntry,
  AdminWorldState,
  AuditEntry,
  AuditPage,
  EventCancelled,
  LogPage,
  PauseChange,
} from '@/domain/admin';
import { createAdminChatHandlers, MockChat } from './chat';
import { createReviewHandlers, MockReviewQueue } from './adminReview';
import type { AiLayer, AiProposals, AiUsageSummary, AiUsageTotals } from '@/domain/ai';

/** The admin token the mock server accepts (`pnpm dev:mock`, tests). Anything else answers 401. */
export const MOCK_ADMIN_TOKEN = 'mock-admin';

const LOG_KINDS = ['world_event_started', 'battle_ended', 'moved', 'item_gained'] as const;
const LOG_CHARACTERS = [7, 8, 9] as const;

/** 75 stored events of three characters, one per game minute, newest last (the page reverses). */
function seedLogs(nowMs: number): AdminLogEntry[] {
  const seqOf = new Map<number, number>();
  return Array.from({ length: 75 }, (_, i) => {
    const character_id = LOG_CHARACTERS[i % LOG_CHARACTERS.length]!;
    const seq = (seqOf.get(character_id) ?? 0) + 1;
    seqOf.set(character_id, seq);
    const kind = LOG_KINDS[i % LOG_KINDS.length]!;
    return {
      character_id,
      seq,
      at_ms: nowMs - (75 - i) * 60_000,
      kind,
      text: `기록 ${i + 1}: ${kind}`,
      state_version: i + 1,
      body: { kind },
    };
  });
}

const failure = (status: number, error: string) => HttpResponse.json({ error }, { status });

const usage = (calls: number, costMicro: number): AiUsageTotals => ({
  calls,
  errors: Math.floor(calls / 20),
  fallbacks: Math.floor(calls / 10),
  tokens_in: calls * 900,
  tokens_out: calls * 210,
  cost_micro_usd: costMicro,
  unpriced_calls: 0,
  simulated_calls: 0,
  latency_ms_sum: calls * 640,
  latency_ms_max: 4_200,
});

const LAYERS: readonly AiLayer[] = ['world', 'chief', 'individual'];

/**
 * Mock of the operations server (design/16): pause state, the append-only audit log and reports.
 * Mutations are server-side in the real thing; here they just keep the mock consistent.
 */
export class MockAdmin {
  /** World pause (`world_control`); player actions and chat answer `WORLD_PAUSED` while set. */
  paused = false;
  private changedAtMs: number | null = null;
  /** Event id → state of the world events this mock lets the operator cancel. */
  private events = new Map<number, 'proposed' | 'active' | 'ended' | 'cancelled'>();
  private logs: AdminLogEntry[] = seedLogs(Date.now());
  private audit: AuditEntry[] = [];
  private nextAuditId = 1;
  /** Chat server mock (lines, blocks, reports, mutes); its operator actions land in the audit log. */
  readonly chat = new MockChat((action, target) => this.record(action, target));
  readonly reviews = new MockReviewQueue();

  constructor() {
    this.reset();
  }

  reset(): void {
    this.paused = false;
    this.changedAtMs = null;
    this.events = new Map([
      [40, 'ended'],
      [41, 'active'],
      [42, 'proposed'],
    ]);
    this.logs = seedLogs(Date.now());
    this.audit = [];
    this.nextAuditId = 1;
    this.reviews.reset();
    this.chat.reset();
  }

  world(): AdminWorldState {
    return {
      paused: this.paused,
      changed_at_ms: this.changedAtMs,
      game_time: 86_400,
      time_scale: 60,
      server_time_ms: Date.now(),
    };
  }

  /** `null` = the state already is the wanted one (409). */
  setPaused(paused: boolean): PauseChange | null {
    if (this.paused === paused) return null;
    this.paused = paused;
    this.changedAtMs = Date.now();
    this.record(paused ? 'world_pause' : 'world_resume', null);
    return { paused, changed_at_ms: this.changedAtMs };
  }

  cancelEvent(id: number): EventCancelled | 'not_found' | 'already_ended' {
    const state = this.events.get(id);
    if (state === undefined) return 'not_found';
    if (state !== 'proposed' && state !== 'active') return 'already_ended';
    this.events.set(id, 'cancelled');
    this.record('event_cancel', `event:${id}`);
    return { event_id: id, previous_state: state, state: 'cancelled' };
  }

  /** Newest first; `beforeId` pages backwards (exclusive). */
  auditPage(q: URLSearchParams): AuditPage {
    const limit = pageLimit(q);
    const before = q.has('before_id') ? Number(q.get('before_id')) : Infinity;
    const action = q.get('action');
    const character = q.get('character_id');
    const older = this.audit
      .filter(
        (e) =>
          e.id < before &&
          (!action || e.action === action) &&
          (!character || e.subject === character || e.subject === `character:${character}`) &&
          inRange(e.at_ms, q),
      )
      .reverse();
    const entries = older.slice(0, limit);
    return { entries, next_before_id: older.length > limit ? (entries.at(-1)?.id ?? null) : null };
  }

  /** Newest first; the cursor is the `at_ms:character:seq` of the last row served. */
  logPage(q: URLSearchParams): LogPage | 'bad_kind' | 'bad_before' {
    const kind = q.get('kind');
    if (kind && !(LOG_KINDS as readonly string[]).includes(kind)) return 'bad_kind';
    const cursor = q.get('before');
    const before = cursor === null ? Infinity : Number(cursor);
    if (!Number.isFinite(before) && cursor !== null) return 'bad_before';
    const character = q.get('character_id');
    const limit = pageLimit(q);
    const older = this.logs
      .map((e, index) => ({ e, index }))
      .filter(
        ({ e, index }) =>
          index < before &&
          (!kind || e.kind === kind) &&
          (!character || e.character_id === Number(character)) &&
          inRange(e.at_ms, q),
      )
      .reverse();
    const page = older.slice(0, limit);
    return {
      entries: page.map(({ e }) => e),
      next_before: older.length > limit ? String(page.at(-1)!.index) : null,
    };
  }

  aiUsage(month: string): AiUsageSummary {
    const by_layer = {
      world: usage(40, 41_000),
      chief: usage(180, 230_000),
      individual: usage(0, 0),
    };
    return {
      month,
      by_layer,
      rows: LAYERS.filter((layer) => by_layer[layer].calls > 0).map((layer) => ({
        layer,
        provider: 'mock-provider',
        model: 'mock-model',
        mode: 'live',
        totals: by_layer[layer],
      })),
    };
  }

  aiProposals(): AiProposals {
    return {
      recent: [
        { layer: 'chief', proposer: 'kingdom:1', accepted: true, source: 'ai' },
        {
          layer: 'chief',
          proposer: 'kingdom:2',
          accepted: false,
          reject_reason: 'RULE_VIOLATION',
          source: 'policy',
        },
      ],
    };
  }

  private record(action: string, subject: string | null): void {
    this.audit.push({
      id: this.nextAuditId++,
      at_ms: Date.now(),
      action,
      subject,
      detail: {},
    });
  }
}

const pageLimit = (q: URLSearchParams) =>
  Math.min(200, Math.max(1, Number(q.get('limit') ?? 50) || 50));

const inRange = (atMs: number, q: URLSearchParams) =>
  atMs >= Number(q.get('from_ms') ?? -Infinity) && atMs < Number(q.get('to_ms') ?? Infinity);

export const mockAdmin = new MockAdmin();

const unauthorized = () => new HttpResponse(null, { status: 401, statusText: 'Unauthorized' });
const isAdmin = (request: Request) =>
  request.headers.get('Authorization') === `Bearer ${MOCK_ADMIN_TOKEN}`;

/** Handlers for `/api/admin/*` and the admin-only reads under `/api/ai/*`; each needs the mock token. */
export function createAdminHandlers(admin: MockAdmin) {
  const guarded =
    (answer: (request: Request) => Response | Promise<Response>) =>
    ({ request }: { request: Request }) =>
      isAdmin(request) ? answer(request) : unauthorized();
  return [
    ...createReviewHandlers(admin.reviews, guarded),
    ...createAdminChatHandlers(admin.chat, guarded),
    http.get(
      '/api/ai/proposals',
      guarded(() => HttpResponse.json(admin.aiProposals())),
    ),
    http.get(
      '/api/ai/usage',
      guarded((request) => {
        const month = new URL(request.url).searchParams.get('month');
        return HttpResponse.json(admin.aiUsage(month ?? new Date().toISOString().slice(0, 7)));
      }),
    ),
    http.get(
      '/api/admin/world',
      guarded(() => HttpResponse.json(admin.world())),
    ),
    http.post(
      '/api/admin/world/pause',
      guarded(() => {
        const change = admin.setPaused(true);
        return change ? HttpResponse.json(change) : failure(409, 'already_paused');
      }),
    ),
    http.post(
      '/api/admin/world/resume',
      guarded(() => {
        const change = admin.setPaused(false);
        return change ? HttpResponse.json(change) : failure(409, 'not_paused');
      }),
    ),
    http.post(
      '/api/admin/events/:id/cancel',
      guarded((request) => {
        const id = Number(new URL(request.url).pathname.split('/').at(-2));
        const result = admin.cancelEvent(id);
        if (result === 'not_found') return failure(404, 'not_found');
        if (result === 'already_ended') return failure(409, 'already_ended');
        return HttpResponse.json(result);
      }),
    ),
    http.get(
      '/api/admin/audit',
      guarded((request) => HttpResponse.json(admin.auditPage(new URL(request.url).searchParams))),
    ),
    http.get(
      '/api/admin/logs',
      guarded((request) => {
        const page = admin.logPage(new URL(request.url).searchParams);
        return typeof page === 'string' ? failure(400, page) : HttpResponse.json(page);
      }),
    ),
  ];
}
