import type { LineSource } from './dialogue';
import type { WorldSnapshot } from './snapshot';

/**
 * AI status and staged narration (design/15 "PHASE 3 계약", server SRV-166 #297).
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

/** `narration` field on an event: a staged text next to the plain `text`. */
export interface EventNarration {
  text: string;
  source: LineSource;
}

export type AiLayer = 'world' | 'chief' | 'individual';

export interface AiLayerStats {
  calls: number;
  tokens_in: number;
  tokens_out: number;
  fallbacks: number;
  p95_ms: number;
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

/** Text to show for an event: the staged narration when the server sent one, else its `text`. */
export function eventDisplayText(e: { text: string; narration?: EventNarration }): string {
  const n = e.narration?.text?.trim();
  return n ? n : e.text;
}
