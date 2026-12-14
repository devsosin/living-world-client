import { restText } from '@/domain/rest';
import type { GameSeconds } from '@/domain/types';
import type { Rest } from '@/domain/rest';

/** "휴식 중 (거점) · 가득 참까지 N분" while the server says the character is resting. */
export function RestStatus({ rest, now }: { rest: Rest; now: GameSeconds }) {
  return (
    <p
      role="status"
      className="rounded border border-emerald-700 bg-emerald-950/40 px-2 py-1 text-sm text-emerald-200"
    >
      <span aria-hidden="true">💤 </span>
      {restText(rest, now)}
    </p>
  );
}
