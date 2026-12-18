import {
  changedFields,
  REVIEW_ACTION_LABEL,
  reasonLabel,
  type ReviewAuditEntry,
} from '@/domain/adminReview';
import { Time } from './Time';

/** Every decision on one proposal, oldest first; edits show which fields changed. */
export function ReviewAuditTrail({ audit }: { audit: ReviewAuditEntry[] }) {
  return (
    <ol aria-label="제안 감사 기록" className="flex flex-col gap-2 text-sm">
      {audit.map((e, i) => (
        <li key={i} className="flex flex-col gap-0.5 border-l-2 border-neutral-600 pl-2">
          <span className="flex flex-wrap gap-x-2">
            <Time iso={new Date(e.at_ms).toISOString()} />
            <span className="font-semibold">{REVIEW_ACTION_LABEL[e.action]}</span>
            {e.note ? <span className="text-neutral-300">{reasonLabel(e.note)}</span> : null}
          </span>
          {e.before && e.after
            ? changedFields(e.before, e.after).map((c) => (
                <span key={c.label} className="text-xs text-neutral-300">
                  {c.label}: <s>{c.before}</s> → {c.after}
                </span>
              ))
            : null}
        </li>
      ))}
    </ol>
  );
}
