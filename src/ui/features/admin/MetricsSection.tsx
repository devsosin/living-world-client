import { useQuery } from '@tanstack/react-query';
import { formatMicroUsd, meanLatencyMs, type AiLayer } from '@/domain/ai';
import { useApi } from '@/ui/hooks/apiContext';
import { ADMIN_KEY, useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, Empty, LoadFailed } from './AdminSection';

const LAYER_LABEL: Record<AiLayer, string> = {
  world: '세계',
  chief: '수장',
  individual: '개인',
};
const LAYERS = Object.keys(LAYER_LABEL) as AiLayer[];

/** AI health (`/ai/status`, open) and this month's cost and latency (`/ai/usage`, admin). */
export function MetricsSection() {
  const api = useApi();
  const status = useQuery({
    queryKey: [ADMIN_KEY, 'ai-status'],
    queryFn: () => api.getAiStatus(),
    refetchInterval: 15_000,
  });
  const usage = useAdminQuery(['ai-usage'], (admin) => admin.getAiUsage(), 60_000);
  return (
    <AdminSection title="AI 지표" hint="비용·지연·폴백 비율. 이번 달 합계.">
      {status.isError || usage.isError ? <LoadFailed /> : null}
      {status.data ? (
        <p className="text-sm">
          모드 {status.data.mode} · 차단기 {status.data.breaker} · 예산 {status.data.budget.used}/
          {status.data.budget.limit}
        </p>
      ) : null}
      {usage.data ? (
        <table className="w-full text-left text-sm">
          <caption className="sr-only">{usage.data.month} AI 사용량</caption>
          <thead className="text-xs text-neutral-400">
            <tr>
              <th scope="col">계층</th>
              <th scope="col">호출</th>
              <th scope="col">폴백</th>
              <th scope="col">평균 지연</th>
              <th scope="col">비용</th>
            </tr>
          </thead>
          <tbody>
            {LAYERS.map((layer) => {
              const t = usage.data.by_layer[layer];
              if (!t) return null;
              const mean = meanLatencyMs(t);
              return (
                <tr key={layer}>
                  <th scope="row" className="font-normal">
                    {LAYER_LABEL[layer]}
                  </th>
                  <td>{t.calls}</td>
                  <td>{t.fallbacks}</td>
                  <td>{mean === null ? '-' : `${mean}ms`}</td>
                  <td>{formatMicroUsd(t.cost_micro_usd)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : usage.isSuccess ? (
        <Empty>사용량이 없다.</Empty>
      ) : null}
    </AdminSection>
  );
}
