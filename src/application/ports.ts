import type {
  ProposalEnvelope,
  ReviewApproved,
  ReviewDetail,
  ReviewItem,
  ReviewStatus,
} from '@/domain/adminReview';
import type { CharacterSummary, GuestAccount, Me, Session } from '@/domain/account';
import type {
  AdminWorldState,
  AuditPage,
  AuditQuery,
  EventCancelled,
  LogPage,
  LogQuery,
  PauseChange,
} from '@/domain/admin';
import type {
  ChatChannel,
  ChatHistory,
  ChatMessage,
  ChatMute,
  ChatMuteDraft,
  ChatReport,
  WritableChannel,
} from '@/domain/chat';
import type { AiProposals, AiStatus, AiUsageSummary } from '@/domain/ai';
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
  /**
   * Chat (design/12). `sendChat` answers with the server's line: the sender does not get their own
   * line over the socket, and nothing is drawn before this answer. Failures: `CHAT_MUTED` (403),
   * `CHAT_RATE_LIMITED` (429), `CHAT_INVALID` (422).
   */
  sendChat(channel: WritableChannel, text: string): Promise<ChatMessage>;
  /** Recent lines of one channel, oldest first, without lines from players the caller blocked. */
  getChat(channel: ChatChannel, limit?: number): Promise<ChatHistory>;
  /** Character ids the caller blocks. Block/unblock answer with the new list (idempotent). */
  getBlocked(): Promise<number[]>;
  blockCharacter(characterId: number): Promise<number[]>;
  unblockCharacter(characterId: number): Promise<number[]>;
  /** Report = record only (D-193 A): nobody is muted by it. Returns the report number. */
  reportChat(channel: ChatChannel, messageId: number, reason: string): Promise<number>;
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
  /** `chat_message` (no seq, not replayed: missed lines come from `getChat`). Ignored when omitted. */
  onChat?(message: ChatMessage): void;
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

/**
 * Where the admin token lives for this browser tab (session storage; gone when the tab closes). The
 * token is a credential: it is only ever sent as the `Authorization` header of admin calls.
 */
export interface AdminSessionPort {
  getToken(): string | null;
  setToken(token: string): void;
  clear(): void;
  /** For `useSyncExternalStore`; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/**
 * Operations calls (`/admin`, design/16). Every call carries the session token; a wrong or missing
 * token throws `ApiError` (401, or 403/404 when the server has admin switched off). The server
 * decides and records each operation in the audit log; nothing is applied locally.
 */
export interface AdminPort {
  /** Checks `token` without storing it (`ApiError` 401 = wrong token). */
  verify(token: string): Promise<void>;
  getWorld(): Promise<AdminWorldState>;
  /** `ApiError` 409 `already_paused` / `not_paused`; 400 `bad_reason`. */
  pauseWorld(reason?: string): Promise<PauseChange>;
  resumeWorld(reason?: string): Promise<PauseChange>;
  /** Cancels a proposed or active world event with no result; 404 `not_found`, 409 `already_ended`. */
  cancelEvent(eventId: number, reason?: string): Promise<EventCancelled>;
  getAuditLog(query?: AuditQuery): Promise<AuditPage>;
  /** Stored world events of all characters (or one), newest first. */
  getLogs(query?: LogQuery): Promise<LogPage>;
  /** Player reports of chat lines, newest first (`GET /admin/chat/reports`). */
  getChatReports(limit?: number): Promise<ChatReport[]>;
  /** Mutes and suspensions on record (also the ones whose period ran out: `active: false`). */
  getChatMutes(): Promise<ChatMute[]>;
  /** Sets or replaces a mute/suspension; `ApiError` 404 = no such character. */
  setChatMute(characterId: number, draft: ChatMuteDraft): Promise<ChatMute>;
  /** Lifts it; 404 = none was set. */
  liftChatMute(characterId: number): Promise<void>;
  /** `GET /api/ai/usage`: this month unless `month` (`YYYY-MM`) is given. */
  getAiUsage(month?: string): Promise<AiUsageSummary>;
  /** `GET /api/ai/proposals`: the latest proposal decisions, oldest first. */
  getAiProposals(): Promise<AiProposals>;
  /** Review queue (server SRV-179), oldest first; all statuses when `status` is omitted. */
  listReviews(status?: ReviewStatus): Promise<ReviewItem[]>;
  getReview(id: number): Promise<ReviewDetail>;
  /** Replaces the body of a pending item (`proposal_id` and `layer` unchanged). Rules are checked on approve. */
  editReview(id: number, proposal: ProposalEnvelope, note?: string): Promise<ReviewItem>;
  /** The server re-validates; a failed check still answers 200 with `status: 'invalid'`. */
  approveReview(id: number): Promise<ReviewApproved>;
  rejectReview(id: number, note?: string): Promise<ReviewItem>;
}

/**
 * Where the player's session lives on this device (local storage: it must survive a closed tab, the
 * server slides the expiry for 30 days). The token is a credential: it only ever goes out as the
 * `Authorization` header / the WebSocket subprotocol, never into logs or UI state.
 */
export interface PlayerSessionPort {
  getToken(): string | null;
  setSession(session: Session): void;
  /** Drops the session (logout, or the server no longer takes it). Flags `rejected` when `expired`. */
  clear(reason?: 'logout' | 'expired'): void;
  /** True after the server refused the stored session in this page: the entry flow asks for the recovery code. */
  wasRejected(): boolean;
  /** A code shown once and not yet confirmed as saved; survives a reload (this tab only). */
  getPendingRecoveryCode(): string | null;
  setPendingRecoveryCode(code: string | null): void;
  /** For `useSyncExternalStore`; returns the unsubscribe function. */
  subscribe(listener: () => void): () => void;
}

/** Account calls (server docs/accounts.md). Failures throw `ApiError`; 401 on recover = wrong code. */
export interface AccountPort {
  /** `POST /auth/guest`. Stores the session; the returned code is shown once. */
  createGuest(): Promise<GuestAccount>;
  /** `POST /auth/recover`. Stores the new session. */
  recover(recoveryCode: string): Promise<void>;
  /** `POST /auth/logout`, then drops the session even when the call fails (this device is done either way). */
  logout(): Promise<void>;
  getMe(): Promise<Me>;
  /** `POST /characters`: one per account; the name is unique in the world. */
  createCharacter(name: string): Promise<CharacterSummary>;
}
