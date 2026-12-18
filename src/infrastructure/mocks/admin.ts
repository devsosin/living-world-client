import { http, HttpResponse } from 'msw';
import type { AbuseReport, AdminWorldState, AuditEntry } from '@/domain/admin';
import { createReviewHandlers, MockReviewQueue } from './adminReview';
import type { AiLayer, AiProposals, AiUsageSummary, AiUsageTotals } from '@/domain/ai';

/** The admin token the mock server accepts (`pnpm dev:mock`, tests). Anything else answers 401. */
export const MOCK_ADMIN_TOKEN = 'mock-admin';

const ACTOR = 'a1b2c3d4';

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

function seedReports(): AbuseReport[] {
  return [
    {
      id: 2,
      at: '2026-12-18T09:40:00Z',
      reporter: '여행자 하늘',
      target: '말썽꾼',
      reason: '채팅에서 욕설',
    },
    {
      id: 1,
      at: '2026-12-17T21:05:00Z',
      reporter: '여행자 달',
      target: '말썽꾼',
      reason: '도배',
    },
  ];
}

/**
 * Mock of the operations server (design/16): pause state, the append-only audit log and reports.
 * Mutations are server-side in the real thing; here they just keep the mock consistent.
 */
export class MockAdmin {
  private paused = false;
  private audit: AuditEntry[] = [];
  private nextAuditId = 1;
  readonly reports: AbuseReport[] = seedReports();
  readonly reviews = new MockReviewQueue();

  reset(): void {
    this.paused = false;
    this.audit = [];
    this.nextAuditId = 1;
    this.reviews.reset();
    this.reports.splice(0, this.reports.length, ...seedReports());
  }

  world(): AdminWorldState {
    return { paused: this.paused };
  }

  setPaused(paused: boolean): AdminWorldState {
    this.paused = paused;
    this.record(paused ? 'world.pause' : 'world.resume', null, 'ok');
    return this.world();
  }

  cancelEvent(id: number): void {
    this.record('event.cancel', `event:${id}`, 'ok');
  }

  /** Newest first; `beforeId` pages backwards (exclusive). */
  auditPage(limit: number, beforeId: number) {
    const older = this.audit.filter((e) => e.id < beforeId).reverse();
    const entries = older.slice(0, limit);
    return {
      entries,
      next_before_id: older.length > limit ? (entries.at(-1)?.id ?? null) : null,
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

  private record(action: string, target: string | null, result: string): void {
    this.audit.push({
      id: this.nextAuditId++,
      at: new Date().toISOString(),
      actor: ACTOR,
      action,
      target,
      result,
    });
  }
}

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
      guarded(() => HttpResponse.json(admin.setPaused(true))),
    ),
    http.post(
      '/api/admin/world/resume',
      guarded(() => HttpResponse.json(admin.setPaused(false))),
    ),
    http.post('/api/admin/events/:id/cancel', ({ request, params }) => {
      if (!isAdmin(request)) return unauthorized();
      admin.cancelEvent(Number(params.id));
      return HttpResponse.json({ ok: true });
    }),
    http.get(
      '/api/admin/audit',
      guarded((request) => {
        const q = new URL(request.url).searchParams;
        const limit = Math.min(200, Math.max(1, Number(q.get('limit') ?? 50) || 50));
        const before = q.has('before_id') ? Number(q.get('before_id')) : Infinity;
        return HttpResponse.json(admin.auditPage(limit, before));
      }),
    ),
    http.get(
      '/api/admin/reports',
      guarded(() => HttpResponse.json({ reports: admin.reports })),
    ),
  ];
}
