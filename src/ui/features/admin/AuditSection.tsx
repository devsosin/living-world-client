import { memo, useCallback, useState } from 'react';
import { AUDIT_ACTIONS, type AuditEntry, type AuditQuery } from '@/domain/admin';
import type { AdminPort } from '@/application/ports';
import { useAdminPaged } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { filterInputClass, OpsFilters } from './OpsFilters';
import { PagedFooter } from './PagedFooter';
import { Time } from './Time';

const PAGE = 30;

type Filters = Pick<AuditQuery, 'action' | 'characterId' | 'fromMs' | 'toMs'>;

const AuditRow = memo(function AuditRow({ entry }: { entry: AuditEntry }) {
  return (
    <li className="flex flex-wrap gap-x-2">
      <Time iso={new Date(entry.at_ms).toISOString()} />
      <span>{entry.action}</span>
      {entry.subject ? <span className="text-neutral-400">{entry.subject}</span> : null}
      {detailText(entry.detail) ? (
        <span className="min-w-0 break-all text-neutral-500">{detailText(entry.detail)}</span>
      ) : null}
    </li>
  );
});

/** `{}` and `null` say nothing; anything else is shown as plain text. */
function detailText(detail: unknown): string {
  if (detail === null || detail === undefined) return '';
  const text = JSON.stringify(detail);
  return text === '{}' ? '' : text;
}

/** Append-only record of every operation (time, action, subject, detail), newest first, paged and filterable. */
export function AuditSection() {
  const [filters, setFilters] = useState<Filters>({});
  const fetchPage = useCallback(
    async (admin: AdminPort, cursor: number | undefined) => {
      const page = await admin.getAuditLog({ ...filters, limit: PAGE, beforeId: cursor });
      return { entries: page.entries, next: page.next_before_id };
    },
    [filters],
  );
  const audit = useAdminPaged<AuditEntry, number>(['audit', filters], fetchPage);
  return (
    <AdminSection title="감사 로그" hint="모든 운영 조작이 남는다. 지우거나 고칠 수 없다.">
      <OpsFilters<Filters>
        label="감사 로그 필터"
        applied={filters}
        onApply={setFilters}
        build={(common, action) => ({ ...common, action: action || undefined })}
        extra={({ id, value, onChange }) => ({
          title: '조작',
          node: (
            <select
              id={id}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className={filterInputClass}
            >
              <option value="">전체</option>
              {AUDIT_ACTIONS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          ),
        })}
      />
      {audit.isError ? <LoadFailed /> : null}
      {audit.isSuccess && audit.entries.length === 0 ? <Empty>기록이 없다.</Empty> : null}
      {audit.entries.length > 0 ? (
        <ol aria-label="감사 로그" className="flex flex-col gap-1 text-sm">
          {audit.entries.map((e) => (
            <AuditRow key={e.id} entry={e} />
          ))}
        </ol>
      ) : null}
      <PagedFooter
        hasMore={audit.hasMore}
        loading={audit.loading}
        failed={audit.moreFailed}
        frozen={audit.frozen}
        onMore={() => void audit.loadMore()}
        onRefresh={audit.refresh}
      />
    </AdminSection>
  );
}
