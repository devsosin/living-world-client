import type {
  AdminWorldState,
  AuditPage,
  EventCancelled,
  LogPage,
  PauseChange,
} from '@/domain/admin';
import type { AiLayer, AiUsageRow, AiUsageSummary, AiUsageTotals } from '@/domain/ai';
import { isObject, need } from './decode';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const TOTAL_KEYS = [
  'calls',
  'errors',
  'fallbacks',
  'tokens_in',
  'tokens_out',
  'cost_micro_usd',
  'unpriced_calls',
  'simulated_calls',
  'latency_ms_sum',
  'latency_ms_max',
] as const satisfies readonly (keyof AiUsageTotals)[];

function decodeTotals(v: unknown, what: string): AiUsageTotals {
  need(isObject(v), what);
  const totals = {} as Record<(typeof TOTAL_KEYS)[number], number>;
  for (const key of TOTAL_KEYS) {
    const n = v[key];
    need(isNum(n), `${what}.${key}`);
    totals[key] = n;
  }
  return totals;
}

/** `GET /api/ai/usage`: month, per-layer totals and the merged rows. */
export function decodeAiUsage(body: unknown): AiUsageSummary {
  need(isObject(body) && typeof body.month === 'string', 'ai usage.month');
  need(isObject(body.by_layer), 'ai usage.by_layer');
  need(Array.isArray(body.rows), 'ai usage.rows');
  const by_layer: AiUsageSummary['by_layer'] = {};
  for (const [layer, totals] of Object.entries(body.by_layer)) {
    by_layer[layer as AiLayer] = decodeTotals(totals, `ai usage.by_layer.${layer}`);
  }
  const rows = body.rows.map((r: unknown): AiUsageRow => {
    need(
      isObject(r) &&
        typeof r.layer === 'string' &&
        typeof r.provider === 'string' &&
        typeof r.model === 'string' &&
        typeof r.mode === 'string',
      'ai usage.rows[]',
    );
    return {
      layer: r.layer as AiLayer,
      provider: r.provider,
      model: r.model,
      mode: r.mode,
      totals: decodeTotals(r.totals, 'ai usage.rows[].totals'),
    };
  });
  return { month: body.month, by_layer, rows };
}

export function decodeAdminWorld(body: unknown): AdminWorldState {
  need(
    isObject(body) &&
      typeof body.paused === 'boolean' &&
      (body.changed_at_ms === null || isNum(body.changed_at_ms)) &&
      isNum(body.game_time) &&
      isNum(body.time_scale) &&
      isNum(body.server_time_ms),
    'admin world',
  );
  return body as unknown as AdminWorldState;
}

export function decodePauseChange(body: unknown): PauseChange {
  need(isObject(body) && typeof body.paused === 'boolean' && isNum(body.changed_at_ms), 'pause');
  return { paused: body.paused, changed_at_ms: body.changed_at_ms };
}

export function decodeEventCancelled(body: unknown): EventCancelled {
  need(
    isObject(body) &&
      isNum(body.event_id) &&
      (body.previous_state === 'proposed' || body.previous_state === 'active') &&
      body.state === 'cancelled',
    'event cancel',
  );
  return body as unknown as EventCancelled;
}

export function decodeAuditPage(body: unknown): AuditPage {
  need(isObject(body) && Array.isArray(body.entries), 'audit.entries');
  need(body.next_before_id === null || isNum(body.next_before_id), 'audit.next_before_id');
  for (const e of body.entries) {
    need(
      isObject(e) &&
        isNum(e.id) &&
        isNum(e.at_ms) &&
        typeof e.action === 'string' &&
        (e.subject === null || typeof e.subject === 'string'),
      'audit.entries[]',
    );
  }
  return body as unknown as AuditPage;
}

export function decodeLogPage(body: unknown): LogPage {
  need(isObject(body) && Array.isArray(body.entries), 'logs.entries');
  need(body.next_before === null || typeof body.next_before === 'string', 'logs.next_before');
  for (const e of body.entries) {
    need(
      isObject(e) &&
        isNum(e.character_id) &&
        isNum(e.seq) &&
        isNum(e.at_ms) &&
        typeof e.kind === 'string' &&
        typeof e.text === 'string' &&
        isNum(e.state_version),
      'logs.entries[]',
    );
  }
  return body as unknown as LogPage;
}
