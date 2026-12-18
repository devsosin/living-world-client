import { useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { Time } from './Time';

const PAGE = 30;

/** Append-only record of every operation (who by token fingerprint, when, what, target, result). */
export function AuditSection() {
  const audit = useAdminQuery(['audit'], (admin) => admin.getAuditLog({ limit: PAGE }), 10_000);
  const rows = audit.data?.entries ?? [];
  return (
    <AdminSection title="감사 로그" hint="모든 운영 조작이 남는다. 지우거나 고칠 수 없다.">
      {audit.isError ? <LoadFailed /> : null}
      {audit.isSuccess && rows.length === 0 ? <Empty>기록이 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ol aria-label="감사 로그" className="flex flex-col gap-1 text-sm">
          {rows.map((e) => (
            <li key={e.id} className="flex flex-wrap gap-x-2">
              <Time iso={e.at} />
              <span>{e.actor}</span>
              <span>{e.action}</span>
              {e.target ? <span className="text-neutral-400">{e.target}</span> : null}
              <span className={e.result === 'ok' ? '' : 'text-red-300'}>{e.result}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </AdminSection>
  );
}
