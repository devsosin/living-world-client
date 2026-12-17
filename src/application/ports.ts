import type { AiProposals, AiStatus } from '@/domain/ai';
import type { AssetManifest } from '@/domain/assets';
import type {
  BattleInputAccepted,
  BattleInputDraft,
  BattleMessage,
  BattleRecordList,
  ReplayResult,
} from '@/domain/battle';
import type { ActionAccepted, ActionDraft } from '@/domain/actions';
import type { CodexIndex, CodexTable, CodexTableId } from '@/domain/codex';
import type { MapPoint } from '@/domain/map';
import type { Nearby } from '@/domain/nearby';
import type { MoveMode, PathPreview } from '@/domain/path';
import type { EventsPage, WorldEvent } from '@/domain/events';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { AllocationPreview } from '@/domain/stats';
import type { ConnectionStatus, EventSeq, StateVersion } from '@/domain/types';

/**
 * Ports: what use cases need from the outside world. Implemented in
 * `infrastructure/`; application code depends on these interfaces only.
 */

/**
 * Talks to the server over HTTPS. The server decides; results are never applied locally.
 * Failures throw `ApiError` (see errors.ts).
 */
export interface ApiPort {
  getSnapshot(): Promise<WorldSnapshot>;
  /**
   * Past confirmed events, newest first (same envelope as the stream). `beforeSeq` pages
   * backwards (exclusive); omitted = the latest page. Read-only.
   */
  getEvents(params?: { limit?: number; beforeSeq?: EventSeq }): Promise<EventsPage>;
  /** `idempotencyKey` defaults to a fresh key; pass the same one when retrying the same intent. */
  submitAction(
    draft: ActionDraft,
    expectedStateVersion: StateVersion,
    idempotencyKey?: string,
  ): Promise<ActionAccepted>;
  /**
   * Sends a battle input (same endpoint, with `battle_id`). Accepted means "applied at
   * `applied_tick`"; the effect is only visible in later frames. Rejections throw `ApiError`.
   */
  /**
   * Read-only path preview to `target` from the character's position (state unchanged, safe to
   * repeat). A target with no way throws `ApiError` with code `UNREACHABLE`.
   */
  previewPath(target: MapPoint, mode?: MoveMode, signal?: AbortSignal): Promise<PathPreview>;
  /**
   * Read-only `allocation_preview` (design/33): the attributes' before/after of +1 in each stat,
   * computed by the server. State unchanged, safe to repeat.
   */
  getAllocationPreview(signal?: AbortSignal): Promise<AllocationPreview>;
  /** Read-only codex (design/27): discovered entries only. Never changes state. */
  getCodexIndex(): Promise<CodexIndex>;
  getCodexTable(table: CodexTableId): Promise<CodexTable>;
  /** Read-only AI health (design/15); old servers answer 404 → `ApiError`. */
  getAiStatus(): Promise<AiStatus>;
  /** Read-only, admin-only (no UI before PHASE 4): the latest proposal decisions, oldest first. */
  getAiProposals(): Promise<AiProposals>;
  /** Read-only: the character's stored battle records, newest first (design/31). `before` = `next_before` of the previous page. */
  getBattleRecords(
    characterId: number | string,
    params?: { limit?: number; before?: number },
  ): Promise<BattleRecordList>;
  /** Read-only: one record, decompressed and checked; a format this client does not know is `{ kind: 'unsupported' }`. */
  getBattleReplay(battleId: number): Promise<ReplayResult>;
  submitBattleInput(
    battleId: number,
    input: BattleInputDraft,
    idempotencyKey?: string,
  ): Promise<BattleInputAccepted>;
}

/** Static art manifest (`/assets/manifest.json`). Not game state; `null` = no assets yet, draw fallbacks. */
export interface AssetsPort {
  getManifest(): Promise<AssetManifest | null>;
}

export interface RealtimeHandlers {
  onEvent(event: WorldEvent): void;
  onSnapshot(snapshot: WorldSnapshot): void;
  onStatus(status: ConnectionStatus): void;
  /** Battle frames/snapshots (no seq, not replayed); ignored when omitted. The battle store applies them. */
  onBattle?(message: BattleMessage): void;
  /** `nearby_updated` (no seq; never moves the resume point). Ignored when omitted. */
  onNearby?(nearby: Nearby): void;
}

/** Subscription to server-confirmed events with resume-from-seq / snapshot resync. */
export interface RealtimePort {
  connect(): void;
  close(): void;
  readonly resumeFrom: EventSeq | null;
  /** Sets the baseline from an HTTP snapshot so the first event is checked against it. */
  seed(baseline: { seq: EventSeq; state_version: StateVersion }): void;
}

export type RealtimeFactory = (handlers: RealtimeHandlers) => RealtimePort;
