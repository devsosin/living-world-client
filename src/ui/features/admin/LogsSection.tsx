import { useQuery } from '@tanstack/react-query';
import { ADMIN_KEY } from '@/ui/hooks/useAdmin';
import { useApi } from '@/ui/hooks/apiContext';
import { AdminSection, Empty, LoadFailed } from './AdminSection';

const PAGE = 20;

/** Latest server-confirmed events (`GET /worlds/{id}/events`, read-only, newest first). */
export function LogsSection() {
  const api = useApi();
  const events = useQuery({
    queryKey: [ADMIN_KEY, 'events'],
    queryFn: () => api.getEvents({ limit: PAGE }),
    refetchInterval: 15_000,
  });
  const rows = events.data?.events ?? [];
  return (
    <AdminSection title="이벤트 로그" hint="최근 확정된 사건. 사건 번호가 취소·감사 대상이 된다.">
      {events.isError ? <LoadFailed /> : null}
      {events.isSuccess && rows.length === 0 ? <Empty>기록이 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ol aria-label="이벤트 로그" className="flex flex-col gap-1 text-sm">
          {rows.map((e) => (
            <li key={e.seq} className="flex gap-2">
              <span className="w-12 shrink-0 text-right tabular-nums text-neutral-400">
                {e.seq}
              </span>
              <span className="w-32 shrink-0 truncate text-neutral-400">{e.kind}</span>
              <span className="min-w-0 break-words">{e.text}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </AdminSection>
  );
}
