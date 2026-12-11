import type { ConnectionStatus } from '@/domain/types';
import { useUiStore } from '@/ui/hooks/useUiStore';

const LABELS: Partial<Record<ConnectionStatus, string>> = {
  connecting: '서버에 연결 중…',
  reconnecting: '연결이 끊겨 다시 연결 중…',
  closed: '서버와 연결이 끊겼습니다',
};

/** Shown only while not connected; the screen keeps the last server-confirmed state meanwhile. */
export function ConnectionBadge() {
  const status = useUiStore((s) => s.connection);
  const label = LABELS[status];
  if (!label) return null;
  return (
    <p
      role="status"
      data-status={status}
      className={`rounded px-2 py-0.5 text-xs ${status === 'closed' ? 'bg-red-900 text-red-100' : 'bg-amber-900 text-amber-100'}`}
    >
      {label}
    </p>
  );
}
