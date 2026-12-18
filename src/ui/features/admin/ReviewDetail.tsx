import { useId, useState, type SubmitEvent } from 'react';
import { ApiError } from '@/application/errors';
import {
  REVIEW_STATUS_LABEL,
  reasonLabel,
  reviewErrorLabel,
  type ProposalEnvelope,
  type ReviewApproved,
  type ReviewItem,
} from '@/domain/adminReview';
import { useAdminMutation, useAdminQuery } from '@/ui/hooks/useAdmin';
import { Empty, LoadFailed } from './AdminSection';
import { ProposalView } from './ProposalView';
import { ReviewAuditTrail } from './ReviewAuditTrail';

/** What went wrong, in words: the server's `error` code, else the HTTP status. */
function errorText(error: unknown): string {
  if (!(error instanceof ApiError)) return '처리하지 못했다.';
  const known = reviewErrorLabel(error.code);
  if (known) return known;
  if (error.status === 400 || error.status === 422) {
    return '서버가 본문 형식을 읽지 못했다. 필드 이름과 값 종류를 확인한다.';
  }
  return `처리하지 못했다 (${error.status}).`;
}

/** Returns the edited proposal, or an error message when the text is not a proposal of the same id and layer. */
function parseEdit(text: string, current: ProposalEnvelope): ProposalEnvelope | string {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    return `JSON 을 읽을 수 없다: ${(e as Error).message}`;
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return '제안은 JSON 객체여야 한다.';
  }
  const next = value as ProposalEnvelope;
  if (next.proposal_id !== current.proposal_id) return reviewErrorLabel('proposal_id_changed')!;
  if (next.layer !== current.layer) return reviewErrorLabel('layer_changed')!;
  return next;
}

function EditForm({ item, onDone }: { item: ReviewItem; onDone: (edited: ReviewItem) => void }) {
  const [text, setText] = useState(() => JSON.stringify(item.proposal, null, 2));
  const [note, setNote] = useState('');
  const [local, setLocal] = useState<string | null>(null);
  const edit = useAdminMutation((admin, p: ProposalEnvelope) =>
    admin.editReview(item.id, p, note.trim() || undefined),
  );
  const textId = useId();
  const noteId = useId();

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const parsed = parseEdit(text, item.proposal);
    if (typeof parsed === 'string') return setLocal(parsed);
    setLocal(null);
    edit.mutate(parsed, { onSuccess: onDone });
  }

  const error = local ?? (edit.isError ? errorText(edit.error) : null);
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <label htmlFor={textId} className="text-xs text-neutral-300">
        제안 본문 (JSON). 제안 ID·계층은 바꿀 수 없다. 규칙 검증은 승인할 때 서버가 한다.
      </label>
      <textarea
        id={textId}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={12}
        spellCheck={false}
        className="rounded border border-neutral-600 bg-neutral-900 p-2 font-mono text-xs"
      />
      <label htmlFor={noteId} className="text-xs text-neutral-300">
        수정 메모 (선택)
      </label>
      <input
        id={noteId}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3"
      />
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      <div>
        <button
          type="submit"
          disabled={edit.isPending}
          className="min-h-11 rounded bg-sky-700 px-4 font-semibold disabled:opacity-50"
        >
          수정 저장
        </button>
      </div>
    </form>
  );
}

function Outcome({ result }: { result: ReviewApproved }) {
  const { decision } = result;
  return decision.accepted ? (
    <p role="status" className="text-sm text-emerald-300">
      승인해서 서버가 다시 검증하고 적용했다.
    </p>
  ) : (
    <p role="alert" className="text-sm text-red-300">
      승인했지만 서버 재검증에서 걸러져 적용되지 않았다:{' '}
      {reasonLabel(decision.reject_reason ?? '사유 없음')}
    </p>
  );
}

/** One proposal: readable body, validation result, edit / approve / reject (pending only) and the audit trail. */
export function ReviewDetail({ id }: { id: number }) {
  const detail = useAdminQuery(['review', id], (admin) => admin.getReview(id), 10_000);
  const [mode, setMode] = useState<'view' | 'edit' | 'reject'>('view');
  const [note, setNote] = useState('');
  const noteId = useId();
  const approve = useAdminMutation((admin, target: number) => admin.approveReview(target));
  const reject = useAdminMutation((admin, arg: { id: number; note?: string }) =>
    admin.rejectReview(arg.id, arg.note),
  );

  if (detail.isError) return <LoadFailed />;
  const item = detail.data;
  if (!item) return <Empty>불러오는 중…</Empty>;

  const pending = item.status === 'pending';
  const busy = approve.isPending || reject.isPending;
  const failure = approve.isError ? approve.error : reject.isError ? reject.error : null;

  return (
    <div aria-label={`제안 ${item.id} 상세`} role="group" className="flex flex-col gap-3">
      <h3 className="font-semibold">
        #{item.id} · {REVIEW_STATUS_LABEL[item.status]}
      </h3>
      {mode === 'edit' && pending ? (
        <EditForm item={item} onDone={() => setMode('view')} />
      ) : (
        <ProposalView proposal={item.proposal} />
      )}

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">검증 결과</h4>
        {pending ? (
          <p className="text-sm text-neutral-300">
            아직 검증하지 않았다. 승인하면 서버가 기존 제안 검증 경로로 다시 검증하고, 걸러지면
            적용하지 않는다.
          </p>
        ) : null}
        {item.status === 'applied' ? (
          <p className="text-sm text-emerald-300">재검증을 통과해 적용됐다.</p>
        ) : null}
        {item.status === 'invalid' ? (
          <p className="text-sm text-red-300">
            재검증에서 걸러졌다: {reasonLabel(item.note ?? '사유 없음')}
          </p>
        ) : null}
        {item.status === 'rejected' ? (
          <p className="text-sm text-neutral-300">거부됨{item.note ? `: ${item.note}` : ''}</p>
        ) : null}
        {item.status === 'approved' ? (
          <p className="text-sm text-neutral-300">승인되어 재검증 중이다.</p>
        ) : null}
        {approve.data ? <Outcome result={approve.data} /> : null}
      </div>

      {pending && mode !== 'edit' ? (
        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => approve.mutate(item.id)}
            className="min-h-11 rounded bg-emerald-700 px-4 font-semibold disabled:opacity-50"
          >
            승인
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode('edit')}
            className="min-h-11 rounded bg-neutral-700 px-4 disabled:opacity-50"
          >
            수정
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setMode(mode === 'reject' ? 'view' : 'reject')}
            className="min-h-11 rounded bg-neutral-700 px-4 disabled:opacity-50"
          >
            거부
          </button>
        </div>
      ) : null}
      {pending && mode === 'reject' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            reject.mutate({ id: item.id, note: note.trim() || undefined });
          }}
          className="flex flex-wrap items-end gap-2"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={noteId} className="text-xs text-neutral-300">
              거부 사유 (선택)
            </label>
            <input
              id={noteId}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 rounded bg-red-800 px-4 font-semibold disabled:opacity-50"
          >
            거부 확정
          </button>
        </form>
      ) : null}
      {failure ? (
        <p role="alert" className="text-sm text-red-300">
          {errorText(failure)}
        </p>
      ) : null}

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">감사 기록</h4>
        <ReviewAuditTrail audit={item.audit} />
      </div>
    </div>
  );
}
