import type { AdminPort, AdminSessionPort } from '@/application/ports';
import { ApiError } from '@/application/errors';
import { apiFetch } from './api';
import { decodeAiProposals } from './decode';
import {
  decodeReviewApproved,
  decodeReviewDetail,
  decodeReviewItem,
  decodeReviewList,
} from './decodeAdminReview';
import {
  decodeAdminWorld,
  decodeAiUsage,
  decodeAuditPage,
  decodeEventCancelled,
  decodeLogPage,
  decodePauseChange,
} from './decodeAdmin';
import { decodeChatMute, decodeChatMutes, decodeChatReports } from './decodeChat';

const muteUrl = (characterId: number) =>
  `/admin/chat/mutes/${encodeURIComponent(String(characterId))}`;

const reasonBody = (reason?: string) => {
  const trimmed = reason?.trim();
  return trimmed ? { reason: trimmed } : undefined;
};

/** `?a=1&b=x` from the defined values only; `''` when there are none. */
function queryString(params: Record<string, string | number | undefined>): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) query.set(key, String(value));
  }
  return query.size > 0 ? `?${query}` : '';
}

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
  const send = (method: 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) =>
    call(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const post = (path: string) => send('POST', path);
  return {
    async verify(token) {
      decodeAiProposals(await call('/ai/proposals', {}, token));
    },
    async getWorld() {
      return decodeAdminWorld(await call('/admin/world'));
    },
    async pauseWorld(reason) {
      return decodePauseChange(await send('POST', '/admin/world/pause', reasonBody(reason)));
    },
    async resumeWorld(reason) {
      return decodePauseChange(await send('POST', '/admin/world/resume', reasonBody(reason)));
    },
    async cancelEvent(eventId, reason) {
      const path = `/admin/events/${encodeURIComponent(String(eventId))}/cancel`;
      return decodeEventCancelled(await send('POST', path, reasonBody(reason)));
    },
    async getAuditLog(q = {}) {
      const qs = queryString({
        limit: q.limit,
        before_id: q.beforeId,
        action: q.action,
        character_id: q.characterId,
        from_ms: q.fromMs,
        to_ms: q.toMs,
      });
      return decodeAuditPage(await call(`/admin/audit${qs}`));
    },
    async getLogs(q = {}) {
      const qs = queryString({
        limit: q.limit,
        before: q.before,
        character_id: q.characterId,
        kind: q.kind,
        from_ms: q.fromMs,
        to_ms: q.toMs,
      });
      return decodeLogPage(await call(`/admin/logs${qs}`));
    },
    async getChatReports(limit) {
      const qs = limit === undefined ? '' : `?${new URLSearchParams({ limit: String(limit) })}`;
      return decodeChatReports(await call(`/admin/chat/reports${qs}`));
    },
    async getChatMutes() {
      return decodeChatMutes(await call('/admin/chat/mutes'));
    },
    async setChatMute(characterId, draft) {
      return decodeChatMute(await send('PUT', muteUrl(characterId), draft));
    },
    async liftChatMute(characterId) {
      await send('DELETE', muteUrl(characterId));
    },
    async getAiUsage(month) {
      const qs = month ? `?${new URLSearchParams({ month })}` : '';
      return decodeAiUsage(await call(`/ai/usage${qs}`));
    },
    async getAiProposals() {
      return decodeAiProposals(await call('/ai/proposals'));
    },
    async listReviews(status) {
      const qs = status ? `?${new URLSearchParams({ status })}` : '';
      return decodeReviewList(await call(`/admin/proposals${qs}`));
    },
    async getReview(id) {
      return decodeReviewDetail(await call(`/admin/proposals/${id}`));
    },
    async editReview(id, proposal, note) {
      return decodeReviewItem(await send('PUT', `/admin/proposals/${id}`, { proposal, note }));
    },
    async approveReview(id) {
      return decodeReviewApproved(await post(`/admin/proposals/${id}/approve`));
    },
    async rejectReview(id, note) {
      return decodeReviewItem(await send('POST', `/admin/proposals/${id}/reject`, { note }));
    },
  };
}
