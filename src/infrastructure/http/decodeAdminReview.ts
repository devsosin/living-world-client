import type {
  ProposalEnvelope,
  ReviewApproved,
  ReviewDetail,
  ReviewItem,
} from '@/domain/adminReview';
import { isObject, need } from './decode';

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function checkEnvelope(v: unknown, what: string): ProposalEnvelope {
  need(
    isObject(v) &&
      isStr(v.proposal_id) &&
      isStr(v.layer) &&
      isStr(v.proposer) &&
      isNum(v.based_on_version) &&
      isObject(v.body) &&
      (v.body.type === 'chief' || v.body.type === 'world'),
    what,
  );
  const body = v.body as Record<string, unknown>;
  if (body.type === 'world') {
    need(isStr(body.template_id) && isStr(body.region_id), `${what}.body`);
    body.factions = Array.isArray(body.factions) ? body.factions : [];
  } else {
    need(isObject(body.action), `${what}.body.action`);
  }
  return v as unknown as ProposalEnvelope;
}

const STATUSES = ['pending', 'approved', 'applied', 'rejected', 'invalid'];
const ACTIONS = ['submitted', 'edited', 'approved', 'rejected', 'applied', 'invalid'];

function checkItem(v: unknown, what: string): ReviewItem {
  need(
    isObject(v) &&
      isNum(v.id) &&
      isStr(v.status) &&
      STATUSES.includes(v.status) &&
      isStr(v.layer) &&
      isNum(v.created_ms) &&
      (v.decided_ms === undefined || isNum(v.decided_ms)) &&
      (v.note === undefined || isStr(v.note)),
    what,
  );
  checkEnvelope(v.proposal, `${what}.proposal`);
  return v as unknown as ReviewItem;
}

export function decodeReviewItem(body: unknown): ReviewItem {
  return checkItem(body, 'review item');
}

export function decodeReviewList(body: unknown): ReviewItem[] {
  need(isObject(body) && Array.isArray(body.items), 'review list.items');
  return body.items.map((item) => checkItem(item, 'review list.items[]'));
}

export function decodeReviewDetail(body: unknown): ReviewDetail {
  const item = checkItem(body, 'review detail');
  const { audit } = body as { audit?: unknown };
  need(Array.isArray(audit), 'review detail.audit');
  for (const e of audit) {
    need(
      isObject(e) && isStr(e.action) && ACTIONS.includes(e.action) && isNum(e.at_ms),
      'review detail.audit[]',
    );
    if (e.before !== undefined) checkEnvelope(e.before, 'audit.before');
    if (e.after !== undefined) checkEnvelope(e.after, 'audit.after');
  }
  return { ...item, audit: audit as ReviewDetail['audit'] };
}

export function decodeReviewApproved(body: unknown): ReviewApproved {
  const item = checkItem(body, 'review approved');
  const { decision } = body as { decision?: unknown };
  need(isObject(decision) && typeof decision.accepted === 'boolean', 'review approved.decision');
  return { ...item, decision: decision as unknown as ReviewApproved['decision'] };
}
