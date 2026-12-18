import { useState } from 'react';
import { REVIEW_STATUS_LABEL, summarizeProposal, type ReviewStatus } from '@/domain/adminReview';
import { useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { ReviewDetail } from './ReviewDetail';
import { Time } from './Time';

type Filter = ReviewStatus | 'all';
const FILTERS: readonly Filter[] = ['pending', 'approved', 'rejected', 'applied', 'invalid', 'all'];
const filterLabel = (f: Filter) => (f === 'all' ? '전체' : REVIEW_STATUS_LABEL[f]);

/** AI proposal review queue (server SRV-179): filter, open one, then approve / edit / reject. */
export function ReviewSection() {
  const [filter, setFilter] = useState<Filter>('pending');
  const [selected, setSelected] = useState<number | null>(null);
  const list = useAdminQuery(['reviews', filter], (admin) =>
    admin.listReviews(filter === 'all' ? undefined : filter),
  );
  const items = list.data ?? [];

  return (
    <AdminSection
      title="AI 제안 검토"
      hint="승인하기 전에는 월드 상태가 바뀌지 않는다. 승인하면 서버가 다시 검증한다."
    >
      <div role="group" aria-label="상태 필터" className="flex flex-wrap gap-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => {
              setFilter(f);
              setSelected(null);
            }}
            className={`min-h-11 rounded px-3 text-sm ${filter === f ? 'bg-sky-700 font-semibold' : 'bg-neutral-700'}`}
          >
            {filterLabel(f)}
          </button>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div>
          {list.isError ? <LoadFailed /> : null}
          {list.isSuccess && items.length === 0 ? <Empty>해당하는 제안이 없다.</Empty> : null}
          <ul aria-label="검토 목록" className="flex flex-col gap-1">
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={selected === item.id}
                  onClick={() => setSelected(item.id)}
                  className={`flex min-h-11 w-full flex-col gap-0.5 rounded border px-3 py-1 text-left text-sm ${selected === item.id ? 'border-sky-500 bg-neutral-700' : 'border-neutral-700 bg-neutral-900'}`}
                >
                  <span className="flex flex-wrap gap-x-2">
                    <span className="font-semibold">#{item.id}</span>
                    <span>{REVIEW_STATUS_LABEL[item.status]}</span>
                    <span className="text-neutral-400">{item.layer}</span>
                  </span>
                  <span>{summarizeProposal(item.proposal)}</span>
                  <Time iso={new Date(item.created_ms).toISOString()} />
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div className="min-w-0">
          {selected === null ? (
            <Empty>목록에서 제안을 고른다.</Empty>
          ) : (
            <ReviewDetail key={selected} id={selected} />
          )}
        </div>
      </div>
    </AdminSection>
  );
}
