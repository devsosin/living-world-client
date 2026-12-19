import { useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';
import { ChatReportRow } from './ChatReportRow';

/**
 * Chat reports, newest first, with mute / suspend / lift per reporter's target (D-193 A: a report is a
 * record, the operator decides). The same list of active restrictions feeds each row's "제한 중" line.
 */
export function ReportsSection() {
  const reports = useAdminQuery(['chat', 'reports'], (admin) => admin.getChatReports(50), 30_000);
  const mutes = useAdminQuery(['chat', 'mutes'], (admin) => admin.getChatMutes(), 30_000);
  const rows = reports.data ?? [];
  const muteOf = (id: number) => mutes.data?.find((m) => m.character_id === id);
  return (
    <AdminSection
      title="채팅 신고"
      hint="신고는 기록만 된다. 음소거·정지는 여기서 직접 걸고 풀며, 감사 로그에 남는다."
    >
      {reports.isError || mutes.isError ? <LoadFailed /> : null}
      {reports.isSuccess && rows.length === 0 ? <Empty>신고가 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ul aria-label="신고 목록" className="flex flex-col gap-2">
          {rows.map((r) => (
            <ChatReportRow key={r.id} report={r} mute={muteOf(r.target_character_id)} />
          ))}
        </ul>
      ) : null}
    </AdminSection>
  );
}
