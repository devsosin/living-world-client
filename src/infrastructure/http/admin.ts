import type { AdminPort, AdminSessionPort } from '@/application/ports';
import { ApiError } from '@/application/errors';
import { apiFetch } from './api';
import { decodeAiProposals } from './decode';
import { decodeAdminWorld, decodeAiUsage, decodeAuditPage, decodeReports } from './decodeAdmin';

/** `ApiPort`'s sibling for operations: same `/api` prefix, every call carries the session token as a Bearer header. */
export function createHttpAdmin(session: AdminSessionPort): AdminPort {
  const call = (path: string, init: RequestInit = {}, token = session.getToken()) => {
    // No token = no request: the server would answer 401 anyway and the caller must show the login.
    if (!token) return Promise.reject(new ApiError(401, 'admin token missing'));
    return apiFetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    });
  };
  const post = (path: string) => call(path, { method: 'POST' });
  return {
    async verify(token) {
      decodeAiProposals(await call('/ai/proposals', {}, token));
    },
    async getWorld() {
      return decodeAdminWorld(await call('/admin/world'));
    },
    async pauseWorld() {
      return decodeAdminWorld(await post('/admin/world/pause'));
    },
    async resumeWorld() {
      return decodeAdminWorld(await post('/admin/world/resume'));
    },
    async cancelEvent(eventId) {
      await post(`/admin/events/${encodeURIComponent(String(eventId))}/cancel`);
    },
    async getAuditLog({ limit, beforeId } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set('limit', String(limit));
      if (beforeId !== undefined) query.set('before_id', String(beforeId));
      const qs = query.size > 0 ? `?${query}` : '';
      return decodeAuditPage(await call(`/admin/audit${qs}`));
    },
    async getReports() {
      return decodeReports(await call('/admin/reports'));
    },
    async getAiUsage(month) {
      const qs = month ? `?${new URLSearchParams({ month })}` : '';
      return decodeAiUsage(await call(`/ai/usage${qs}`));
    },
    async getAiProposals() {
      return decodeAiProposals(await call('/ai/proposals'));
    },
  };
}
