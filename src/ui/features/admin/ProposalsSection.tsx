import { useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';

/** Recent AI proposal decisions. The review queue (approve/reject/edit) arrives with server #313 / client #231. */
export function ProposalsSection() {
  const proposals = useAdminQuery(['ai-proposals'], (admin) => admin.getAiProposals());
  const rows = proposals.data?.recent ?? [];
  return (
    <AdminSection title="AI 제안" hint="최근 결정 기록. 승인·거부 큐는 서버 #313 이후에 붙는다.">
      {proposals.isError ? <LoadFailed /> : null}
      {proposals.isSuccess && rows.length === 0 ? <Empty>제안 기록이 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ul aria-label="AI 제안 기록" className="flex flex-col gap-1 text-sm">
          {rows.map((p, i) => (
            <li key={i} className="flex flex-wrap gap-x-2">
              <span className="text-neutral-400">{p.layer}</span>
              <span>{p.proposer}</span>
              <span>{p.accepted ? '채택' : `거부 (${p.reject_reason ?? '사유 없음'})`}</span>
              <span className="text-neutral-400">{p.source === 'ai' ? 'AI' : '규칙'}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </AdminSection>
  );
}
