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

/** `GET /api/admin/world`; `paused` stops the clock, the scheduler and AI calls (new actions answer `WORLD_PAUSED`). */
export interface AdminWorldState {
  paused: boolean;
}

/** One operation in the audit log (append-only; the token is never recorded, only a short fingerprint). */
export interface AuditEntry {
  id: number;
  /** ISO-8601 time. */
  at: string;
  /** First 8 characters of the token fingerprint. */
  actor: string;
  /** e.g. `world.pause`, `world.resume`, `event.cancel`. */
  action: string;
  target: string | null;
  result: 'ok' | 'rejected' | (string & Record<never, never>);
}

/** `GET /api/admin/audit?limit=&before_id=`, newest first. */
export interface AuditPage {
  entries: AuditEntry[];
  /** `null` when there is nothing older. */
  next_before_id: number | null;
}

/** One player report (what an operator may do with it is open question D-193; list only for now). */
export interface AbuseReport {
  id: number;
  at: string;
  reporter: string;
  target: string;
  reason: string;
}

/** `GET /api/admin/reports`. */
export interface AbuseReports {
  reports: AbuseReport[];
}
