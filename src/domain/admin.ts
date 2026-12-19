/**
 * Operations screen (`/admin`, design/16 "PHASE 4 운영 도구", decision D-194).
 * The `/api/admin/*` contract is the draft in design/15 (server epic #128); where the server has no
 * endpoint yet the MSW mock answers it. There is one role: whoever holds the admin token.
 */

/** Path of the operations screen inside the same SPA. */
export const ADMIN_PATH = '/admin';

/** True for `/admin` and anything under it. */
export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_PATH || pathname.startsWith(`${ADMIN_PATH}/`);
}

/** `GET /api/admin/world`; `paused` stops the clock and new actions (they answer `WORLD_PAUSED`, 422). */
export interface AdminWorldState {
  paused: boolean;
  /** Unix ms of the last pause/resume; `null` when it never changed. */
  changed_at_ms: number | null;
  game_time: number;
  time_scale: number;
  server_time_ms: number;
}

/** Answer of `POST /api/admin/world/pause|resume`. */
export interface PauseChange {
  paused: boolean;
  changed_at_ms: number;
}

/** Longest operator reason the server takes (`bad_reason` above). */
export const REASON_MAX = 200;

/** Answer of `POST /api/admin/events/{id}/cancel`. */
export interface EventCancelled {
  event_id: number;
  previous_state: 'proposed' | 'active';
  state: 'cancelled';
}

/** One operation in the audit log (append-only). `detail` is free-form JSON, shown as text only. */
export interface AuditEntry {
  id: number;
  at_ms: number;
  /** `world_pause`, `world_resume`, `event_cancel`, `chat_mute`, `chat_unmute`, `claim_character`. */
  action: string;
  subject: string | null;
  detail: unknown;
}

export const AUDIT_ACTIONS = [
  'world_pause',
  'world_resume',
  'event_cancel',
  'chat_mute',
  'chat_unmute',
  'claim_character',
] as const;

/** Filters of `GET /api/admin/audit` (newest first, all optional; `toMs` is exclusive). */
export interface AuditQuery {
  limit?: number;
  beforeId?: number;
  action?: string;
  characterId?: number;
  fromMs?: number;
  toMs?: number;
}

export interface AuditPage {
  entries: AuditEntry[];
  /** `null` when there is nothing older. */
  next_before_id: number | null;
}

/** One stored world event of any character (`GET /api/admin/logs`). `seq` is per character. */
export interface AdminLogEntry {
  character_id: number;
  seq: number;
  at_ms: number;
  /** snake_case event kind, e.g. `world_event_started`. */
  kind: string;
  text: string;
  state_version: number;
  body: unknown;
}

export interface LogQuery {
  limit?: number;
  /** Opaque cursor: the previous page's `next_before`. */
  before?: string;
  characterId?: number;
  kind?: string;
  fromMs?: number;
  toMs?: number;
}

export interface LogPage {
  entries: AdminLogEntry[];
  next_before: string | null;
}

/** Stable list key of a log row. */
export const logKey = (e: AdminLogEntry) => `${e.character_id}:${e.seq}`;
