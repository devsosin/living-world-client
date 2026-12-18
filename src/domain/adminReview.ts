/**
 * AI proposal review queue (`/api/admin/proposals*`, server SRV-179 / PR #527, docs/admin-proposals.md).
 * Nothing here is applied locally: the server re-validates on approve and answers the outcome.
 */
import type { AiLayer } from './ai';

export type ReviewStatus = 'pending' | 'approved' | 'applied' | 'rejected' | 'invalid';
export type ReviewAction = 'submitted' | 'edited' | 'approved' | 'rejected' | 'applied' | 'invalid';

export const REVIEW_STATUS_LABEL: Record<ReviewStatus, string> = {
  pending: '검토 대기',
  approved: '승인 처리 중',
  applied: '적용됨',
  rejected: '거부됨',
  invalid: '재검증 실패',
};

export const REVIEW_ACTION_LABEL: Record<ReviewAction, string> = {
  submitted: '큐에 들어옴',
  edited: '수정',
  approved: '승인',
  rejected: '거부',
  applied: '적용',
  invalid: '재검증 실패',
};

/** Body of a proposal: a Chief action or a World event start. Other shapes are kept as-is (`unknown`). */
export type ProposalBody =
  | { type: 'chief'; action: Record<string, unknown> }
  | { type: 'world'; template_id: string; region_id: string; factions: string[] };

/** `ProposalEnvelope`; editing replaces it whole, `proposal_id` and `layer` must stay the same. */
export interface ProposalEnvelope {
  proposal_id: string;
  layer: AiLayer;
  proposer: string;
  based_on_version: number;
  body: ProposalBody;
}

export interface ReviewItem {
  id: number;
  status: ReviewStatus;
  layer: AiLayer;
  proposal: ProposalEnvelope;
  /** Server Unix ms. */
  created_ms: number;
  decided_ms?: number;
  /** Reject memo, or the reason code of a failed re-validation (`status = invalid`). */
  note?: string;
}

export interface ReviewAuditEntry {
  action: ReviewAction;
  at_ms: number;
  before?: ProposalEnvelope;
  after?: ProposalEnvelope;
  note?: string;
}

export interface ReviewDetail extends ReviewItem {
  audit: ReviewAuditEntry[];
}

/** `proposal_decided`: the re-validation result that comes with an approval. */
export interface ProposalDecided {
  layer: AiLayer;
  proposer: string;
  accepted: boolean;
  reject_reason?: string;
  source: 'ai' | 'policy';
}

export interface ReviewApproved extends ReviewItem {
  decision: ProposalDecided;
}

/** Reject-reason codes (`proposal_decided.reject_reason`) in plain Korean; unknown codes show as sent. */
const REASON_LABEL: Record<string, string> = {
  schema_invalid: '형식이 스키마와 맞지 않는다',
  layer_mismatch: '계층과 본문 종류가 맞지 않는다',
  stale_version: '월드 상태가 너무 많이 바뀌었다',
  duplicate: '이미 평가한 제안 ID 다',
  unknown_proposer: '제안자를 찾을 수 없다',
  unknown_template: '모르는 사건 템플릿이다',
  unknown_region: '모르는 지역이다',
  unknown_faction: '모르는 세력이다',
  chief_rule: 'Chief 규칙 위반 (자원·외교 상태·자기 대상 등)',
  event_rule: '사건 규칙 위반 (동시 사건 수·지역 점유·쿨다운 등)',
  not_enabled: '이 세력은 AI Chief 가 꺼져 있다',
  content_budget: '하루 콘텐츠 예산을 넘었다',
  world_unavailable: '월드가 멈춰 있어 검증하지 못했다',
};

/** Errors of the admin proposal endpoints (`{ "error": code }`). */
const ERROR_LABEL: Record<string, string> = {
  not_pending: '이미 처리된 항목이다. 목록을 새로 불러왔다.',
  not_found: '항목을 찾을 수 없다.',
  proposal_id_changed: '제안 ID 는 바꿀 수 없다.',
  layer_changed: '계층은 바꿀 수 없다.',
  unavailable: '서버가 지금 처리하지 못한다.',
};

export const reasonLabel = (code: string): string => REASON_LABEL[code] ?? code;
export const reviewErrorLabel = (code: string | null): string | null =>
  code ? (ERROR_LABEL[code] ?? null) : null;

/** One readable line of what the proposal would do. */
export function summarizeProposal({ body }: ProposalEnvelope): string {
  if (body.type === 'world') {
    const who = body.factions.length > 0 ? ` · 세력 ${body.factions.join(', ')}` : '';
    return `사건 시작 ${body.template_id} @ ${body.region_id}${who}`;
  }
  const { action, ...rest } = body.action as { action?: unknown };
  const args = Object.entries(rest).map(([k, v]) => `${k}=${String(v)}`);
  return `Chief ${typeof action === 'string' ? action : '행동'}${args.length ? ` (${args.join(', ')})` : ''}`;
}

/** Key/value rows of the proposal for a definition list. Nested values are JSON, so nothing is hidden. */
export function proposalFields(p: ProposalEnvelope): [label: string, value: string][] {
  const fields: [string, string][] = [
    ['제안 ID', p.proposal_id],
    ['계층', p.layer],
    ['제안자', p.proposer],
    ['기준 버전', String(p.based_on_version)],
  ];
  const show = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v));
  if (p.body.type === 'world') {
    fields.push(
      ['사건 템플릿', p.body.template_id],
      ['지역', p.body.region_id],
      ['세력', p.body.factions.join(', ') || '없음'],
    );
  } else {
    for (const [k, v] of Object.entries(p.body.action)) fields.push([`행동.${k}`, show(v)]);
  }
  return fields;
}

/** Fields that differ between two versions of a proposal (edit audit). */
export function changedFields(before: ProposalEnvelope, after: ProposalEnvelope) {
  const a = new Map(proposalFields(before));
  return proposalFields(after)
    .filter(([k, v]) => a.get(k) !== v)
    .map(([k, v]) => ({ label: k, before: a.get(k) ?? '없음', after: v }));
}
