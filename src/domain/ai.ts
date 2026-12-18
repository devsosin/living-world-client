import type { LineSource } from './dialogue';
import type { WorldSnapshot } from './snapshot';

/**
 * AI status and staged text (design/15 "PHASE 3 계약", server SRV-166 #297).
 * Every field is optional on the wire: a server without them means "no AI" (`off`, nothing degraded).
 * The AI only phrases things; facts (`kind`, `payload`) stay the server's.
 */

/** `AI_MODE` as the server exposes it (unknown values possible: record/replay/...). */
export type AiMode = 'off' | 'mock' | 'live' | (string & Record<never, never>);

/** `snapshot.ai`: `degraded` = the circuit is open or the budget is spent (template fallback in use). */
export interface AiState {
  mode: AiMode;
  degraded: boolean;
}

/** `staging` field on an event: a staged text next to the plain `text`. */
export interface EventStaging {
  text: string;
  source: LineSource;
}

export type AiLayer = 'world' | 'chief' | 'individual';

/** `today` / `month` usage of a layer (server #333; D-118). */
export interface AiUsageTotals {
  calls: number;
  errors: number;
  fallbacks: number;
  tokens_in: number;
  tokens_out: number;
  cost_micro_usd: number;
  unpriced_calls: number;
  simulated_calls: number;
  latency_ms_sum: number;
  latency_ms_max: number;
}

export interface AiLayerStats {
  calls: number;
  tokens_in: number;
  tokens_out: number;
  fallbacks: number;
  p95_ms: number;
  today?: AiUsageTotals;
  month?: AiUsageTotals;
}

/** `GET /api/ai/status` (read-only, ops/dev). Never carries keys or provider names. */
export interface AiStatus {
  mode: AiMode;
  breaker: 'closed' | 'open' | (string & Record<never, never>);
  budget: { used: number; limit: number };
  by_layer: Partial<Record<AiLayer, AiLayerStats>>;
}

const OFF: AiState = { mode: 'off', degraded: false };

/** The AI state of a snapshot; absent field = AI off. */
export function aiState(snapshot: Pick<WorldSnapshot, 'ai'>): AiState {
  return snapshot.ai ?? OFF;
}

/** True when the AI writes text right now (on and not degraded). */
export function aiActive(snapshot: Pick<WorldSnapshot, 'ai'>): boolean {
  const s = aiState(snapshot);
  return s.mode !== 'off' && !s.degraded;
}

/** Text to show for an event: the staged text when the server sent one, else its `text`. */
export function eventDisplayText(e: { text: string; staging?: EventStaging }): string {
  const n = e.staging?.text?.trim();
  return n ? n : e.text;
}

/** Why the server turned a proposal down (stable codes; unknown values possible). */
export type ProposalRejectReason = string;

/**
 * One row of `GET /api/ai/proposals` (admin-only read, server #334; fixture ai/proposal_decided.json).
 * Types only: the admin UI is PHASE 4. `source: policy` = the rule-based fallback decided instead.
 */
export interface ProposalDecided {
  layer: AiLayer;
  proposer: string;
  accepted: boolean;
  reject_reason?: ProposalRejectReason;
  source: 'ai' | 'policy' | (string & Record<never, never>);
}

export interface AiProposals {
  /** Oldest first. */
  recent: ProposalDecided[];
}

/** One (layer, provider, model, mode) line of the month in `GET /api/ai/usage` (server #333; the provider name is ops-only, admin screen). */
export interface AiUsageRow {
  layer: AiLayer;
  provider: string;
  model: string;
  mode: string;
  totals: AiUsageTotals;
}

/** `GET /api/ai/usage?month=YYYY-MM` (admin-only read, D-118). */
export interface AiUsageSummary {
  month: string;
  by_layer: Partial<Record<AiLayer, AiUsageTotals>>;
  rows: AiUsageRow[];
}

/** micro-USD (1e-6 dollar) as a dollar string for the ops screen. */
export function formatMicroUsd(micro: number): string {
  return `$${(micro / 1_000_000).toFixed(2)}`;
}

/** Mean call latency in ms; `null` with no calls (never divide by zero). */
export function meanLatencyMs(t: Pick<AiUsageTotals, 'calls' | 'latency_ms_sum'>): number | null {
  return t.calls > 0 ? Math.round(t.latency_ms_sum / t.calls) : null;
}
