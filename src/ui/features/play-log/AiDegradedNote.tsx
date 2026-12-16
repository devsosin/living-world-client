import { aiState } from '@/domain/ai';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

/** `ai.degraded`: one muted line, no color alert. The story keeps going with the server's own texts. */
export function AiDegradedNote() {
  const { data } = useSnapshot();
  if (!data || !aiState(data).degraded) return null;
  return (
    <p role="status" data-ai-degraded className="mb-2 text-xs text-neutral-500">
      <span aria-hidden="true">· </span>AI 연출을 잠시 쉬고 기본 문구로 이어 갑니다.
    </p>
  );
}
