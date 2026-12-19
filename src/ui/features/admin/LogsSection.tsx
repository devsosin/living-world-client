import { memo, useCallback, useId, useState } from 'react';
import { logKey, type AdminLogEntry, type LogQuery } from '@/domain/admin';
import { EVENT_KINDS } from '@/domain/eventLog';
import type { AdminPort } from '@/application/ports';
import { useAdminPaged } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { filterInputClass, OpsFilters } from './OpsFilters';
import { PagedFooter } from './PagedFooter';
import { Time } from './Time';

const PAGE = 30;

type Filters = Pick<LogQuery, 'kind' | 'characterId' | 'fromMs' | 'toMs'>;

const LogRow = memo(function LogRow({ entry }: { entry: AdminLogEntry }) {
  return (
    <li className="flex flex-wrap gap-x-2">
      <Time iso={new Date(entry.at_ms).toISOString()} />
      <span className="text-neutral-400">
        #{entry.character_id}·{entry.seq}
      </span>
      <span className="text-neutral-400">{entry.kind}</span>
      <span className="min-w-0 break-words">{entry.text}</span>
    </li>
  );
});

/** Stored world events of every character (`GET /admin/logs`), newest first, paged and filterable. */
export function LogsSection() {
  const [filters, setFilters] = useState<Filters>({});
  const listId = useId();
  const fetchPage = useCallback(
    async (admin: AdminPort, cursor: string | undefined) => {
      const page = await admin.getLogs({ ...filters, limit: PAGE, before: cursor });
      return { entries: page.entries, next: page.next_before };
    },
    [filters],
  );
  const logs = useAdminPaged<AdminLogEntry, string>(['logs', filters], fetchPage);
  return (
    <AdminSection
      title="이벤트 로그"
      hint="확정되어 저장된 사건. 사건 번호가 취소·감사 대상이 된다."
    >
      <OpsFilters<Filters>
        label="이벤트 로그 필터"
        applied={filters}
        onApply={setFilters}
        build={(common, kind) => ({ ...common, kind: kind.trim() || undefined })}
        extra={({ id, value, onChange }) => ({
          title: '종류',
          node: (
            <>
              <input
                id={id}
                list={listId}
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className={`${filterInputClass} w-48`}
              />
              <datalist id={listId}>
                {EVENT_KINDS.map((k) => (
                  <option key={k} value={k} />
                ))}
              </datalist>
            </>
          ),
        })}
      />
      {logs.isError ? <LoadFailed /> : null}
      {logs.isSuccess && logs.entries.length === 0 ? <Empty>기록이 없다.</Empty> : null}
      {logs.entries.length > 0 ? (
        <ol aria-label="이벤트 로그" className="flex flex-col gap-1 text-sm">
          {logs.entries.map((e) => (
            <LogRow key={logKey(e)} entry={e} />
          ))}
        </ol>
      ) : null}
      <PagedFooter
        hasMore={logs.hasMore}
        loading={logs.loading}
        failed={logs.moreFailed}
        frozen={logs.frozen}
        onMore={() => void logs.loadMore()}
        onRefresh={logs.refresh}
      />
    </AdminSection>
  );
}
