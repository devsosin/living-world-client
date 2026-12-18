import { useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { Time } from './Time';

/** Player reports, newest first. Mute/suspend is open question D-193, so this is a list only. */
export function ReportsSection() {
  const reports = useAdminQuery(['reports'], (admin) => admin.getReports(), 30_000);
  const rows = reports.data?.reports ?? [];
  return (
    <AdminSection title="신고" hint="음소거·정지는 소유자 결정(D-193) 뒤에 붙는다.">
      {reports.isError ? <LoadFailed /> : null}
      {reports.isSuccess && rows.length === 0 ? <Empty>신고가 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ul aria-label="신고 목록" className="flex flex-col gap-1 text-sm">
          {rows.map((r) => (
            <li key={r.id}>
              <Time iso={r.at} /> {r.reporter} → {r.target}: {r.reason}
            </li>
          ))}
        </ul>
      ) : null}
    </AdminSection>
  );
}
