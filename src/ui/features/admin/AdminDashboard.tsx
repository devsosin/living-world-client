import { useAdminLogin } from '@/ui/hooks/useAdmin';
import { AuditSection } from './AuditSection';
import { CancelEventSection } from './CancelEventSection';
import { LogsSection } from './LogsSection';
import { MetricsSection } from './MetricsSection';
import { PauseSection } from './PauseSection';
import { ProposalsSection } from './ProposalsSection';
import { ReviewSection } from './ReviewSection';
import { ChatMutesSection } from './ChatMutesSection';
import { ReportsSection } from './ReportsSection';

/** The operations sections (D-194 A): pause, event cancel, logs, metrics, AI proposals, chat reports and mutes, audit. */
export function AdminDashboard() {
  const { logout } = useAdminLogin();
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-3">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">운영 화면</h1>
        <button
          type="button"
          onClick={logout}
          className="min-h-11 rounded bg-neutral-700 px-4 text-sm"
        >
          나가기
        </button>
      </header>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="md:col-span-2">
          <ReviewSection />
        </div>
        <PauseSection />
        <CancelEventSection />
        <MetricsSection />
        <ProposalsSection />
        <div className="md:col-span-2">
          <ReportsSection />
        </div>
        <ChatMutesSection />
        <AuditSection />
        <div className="md:col-span-2">
          <LogsSection />
        </div>
      </div>
    </div>
  );
}
