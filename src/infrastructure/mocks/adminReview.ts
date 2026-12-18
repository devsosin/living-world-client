import { http, HttpResponse } from 'msw';
import type {
  ProposalEnvelope,
  ReviewAction,
  ReviewAuditEntry,
  ReviewDetail,
  ReviewItem,
  ReviewStatus,
} from '@/domain/adminReview';

const REGIONS = ['region:greenvale', 'region:ashen-pass', 'region:saltmarsh'];
const TEMPLATES = ['template:harvest-festival', 'template:bandit-raid', 'template:plague'];
const FACTIONS = ['faction:crown', 'faction:guild', 'faction:wardens'];

const BASE = Date.UTC(2026, 11, 18, 9, 0, 0);

const world = (
  id: string,
  template: string,
  region: string,
  version = 1_200,
): ProposalEnvelope => ({
  proposal_id: id,
  layer: 'world',
  proposer: 'world',
  based_on_version: version,
  body: { type: 'world', template_id: template, region_id: region, factions: ['faction:guild'] },
});

const chief = (id: string, target: string): ProposalEnvelope => ({
  proposal_id: id,
  layer: 'chief',
  proposer: 'faction:crown',
  based_on_version: 1_198,
  body: { type: 'chief', action: { action: 'scout', target } },
});

interface Row {
  item: ReviewItem;
  audit: ReviewAuditEntry[];
}

function seed(): Row[] {
  const row = (
    id: number,
    status: ReviewStatus,
    proposal: ProposalEnvelope,
    audit: ReviewAuditEntry[],
    note?: string,
  ): Row => ({
    item: {
      id,
      status,
      layer: proposal.layer,
      proposal,
      created_ms: BASE + id * 600_000,
      ...(status === 'pending' ? {} : { decided_ms: BASE + id * 600_000 + 300_000 }),
      ...(note ? { note } : {}),
    },
    audit: [{ action: 'submitted', at_ms: BASE + id * 600_000, after: proposal }, ...audit],
  });
  const at = (id: number) => BASE + id * 600_000 + 300_000;
  return [
    row(1, 'pending', world('p-0001', 'template:bandit-raid', 'region:ashen-pass'), []),
    // Unknown region: approving it fails the re-validation until an operator edits it.
    row(2, 'pending', world('p-0002', 'template:harvest-festival', 'region:greenvales'), []),
    row(3, 'pending', chief('p-0003', 'faction:wardens'), []),
    row(4, 'applied', world('p-0004', 'template:plague', 'region:saltmarsh'), [
      { action: 'approved', at_ms: at(4) },
      { action: 'applied', at_ms: at(4) + 40 },
    ]),
    row(
      5,
      'rejected',
      chief('p-0005', 'faction:crown'),
      [{ action: 'rejected', at_ms: at(5), note: '자기 자신을 정찰한다' }],
      '자기 자신을 정찰한다',
    ),
    row(
      6,
      'invalid',
      world('p-0006', 'template:harvest-festival', 'region:nowhere'),
      [
        { action: 'approved', at_ms: at(6) },
        { action: 'invalid', at_ms: at(6) + 30, note: 'unknown_region' },
      ],
      'unknown_region',
    ),
  ];
}

/** The reason the re-validation on approve would give, or `null` when the proposal passes. Stand-in for the server rules. */
function validate(p: ProposalEnvelope): string | null {
  if (p.body.type === 'world') {
    if (!TEMPLATES.includes(p.body.template_id)) return 'unknown_template';
    if (!REGIONS.includes(p.body.region_id)) return 'unknown_region';
    if (p.body.factions.some((f) => !FACTIONS.includes(f))) return 'unknown_faction';
    return null;
  }
  const target = p.body.action.target;
  if (typeof target === 'string' && !FACTIONS.includes(target)) return 'unknown_faction';
  if (target === p.proposer) return 'chief_rule';
  return null;
}

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/** Mock of the review queue (server SRV-179): same transitions, error codes and audit lines as the real one. */
export class MockReviewQueue {
  private rows: Row[] = seed();

  reset(): void {
    this.rows = seed();
  }

  list(status: string | null): { items: ReviewItem[] } {
    if (status && !['pending', 'approved', 'applied', 'rejected', 'invalid'].includes(status)) {
      throw new HttpError(400, 'bad_status');
    }
    return {
      items: this.rows.filter((r) => !status || r.item.status === status).map((r) => r.item),
    };
  }

  detail(id: number): ReviewDetail {
    const row = this.find(id);
    return { ...row.item, audit: row.audit };
  }

  edit(id: number, proposal: ProposalEnvelope, note?: string): ReviewItem {
    const row = this.pending(id);
    if (proposal.proposal_id !== row.item.proposal.proposal_id) {
      throw new HttpError(400, 'proposal_id_changed');
    }
    if (proposal.layer !== row.item.layer) throw new HttpError(400, 'layer_changed');
    this.log(row, 'edited', { before: row.item.proposal, after: proposal, note });
    row.item = { ...row.item, proposal };
    return row.item;
  }

  reject(id: number, note?: string): ReviewItem {
    const row = this.pending(id);
    this.log(row, 'rejected', { note });
    row.item = {
      ...row.item,
      status: 'rejected',
      decided_ms: Date.now(),
      ...(note ? { note } : {}),
    };
    return row.item;
  }

  approve(id: number) {
    const row = this.pending(id);
    this.log(row, 'approved', {});
    const reason = validate(row.item.proposal);
    const status: ReviewStatus = reason ? 'invalid' : 'applied';
    this.log(row, status, reason ? { note: reason } : {});
    row.item = { ...row.item, status, decided_ms: Date.now(), ...(reason ? { note: reason } : {}) };
    return {
      ...row.item,
      decision: {
        layer: row.item.layer,
        proposer: row.item.proposal.proposer,
        accepted: !reason,
        ...(reason ? { reject_reason: reason } : {}),
        source: 'ai' as const,
      },
    };
  }

  private find(id: number): Row {
    const row = this.rows.find((r) => r.item.id === id);
    if (!row) throw new HttpError(404, 'not_found');
    return row;
  }

  private pending(id: number): Row {
    const row = this.find(id);
    if (row.item.status !== 'pending') throw new HttpError(409, 'not_pending');
    return row;
  }

  private log(
    row: Row,
    action: ReviewAction,
    extra: Partial<Omit<ReviewAuditEntry, 'action' | 'at_ms'>>,
  ): void {
    const entry: ReviewAuditEntry = { action, at_ms: Date.now() };
    for (const [k, v] of Object.entries(extra))
      if (v !== undefined) Object.assign(entry, { [k]: v });
    row.audit.push(entry);
  }
}

type Guarded = (
  answer: (request: Request) => Response | Promise<Response>,
) => (ctx: { request: Request }) => Response | Promise<Response>;

/** `/api/admin/proposals*`; `guarded` adds the admin-token check. */
export function createReviewHandlers(queue: MockReviewQueue, guarded: Guarded) {
  const answer = async (run: () => unknown) => {
    try {
      return HttpResponse.json(run() as Record<string, unknown>);
    } catch (e) {
      if (e instanceof HttpError) return HttpResponse.json({ error: e.code }, { status: e.status });
      throw e;
    }
  };
  const idOf = (params: Record<string, unknown>) => Number(params.id);
  return [
    http.get(
      '/api/admin/proposals',
      guarded((request) =>
        answer(() => queue.list(new URL(request.url).searchParams.get('status'))),
      ),
    ),
    http.get('/api/admin/proposals/:id', ({ request, params }) =>
      guarded(() => answer(() => queue.detail(idOf(params))))({ request }),
    ),
    http.put('/api/admin/proposals/:id', ({ request, params }) =>
      guarded(async (req) => {
        const body = (await req.json()) as { proposal: ProposalEnvelope; note?: string };
        return answer(() => queue.edit(idOf(params), body.proposal, body.note));
      })({ request }),
    ),
    http.post('/api/admin/proposals/:id/approve', ({ request, params }) =>
      guarded(() => answer(() => queue.approve(idOf(params))))({ request }),
    ),
    http.post('/api/admin/proposals/:id/reject', ({ request, params }) =>
      guarded(async (req) => {
        const body = (await req.json().catch(() => ({}))) as { note?: string };
        return answer(() => queue.reject(idOf(params), body.note));
      })({ request }),
    ),
  ];
}
