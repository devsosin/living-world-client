import { formatCount } from '@/domain/numberFormat';
import { levelJumpText } from '@/domain/statView';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * 스탯 포인트 알림 (design/33): stays while the snapshot shows unspent points, so a level jump
 * of dozens of levels is one line with the count, not dozens of toasts. When the latest
 * `stat_points_gained` event covered several levels, its range is named too.
 */
export function StatPointsNotice({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const log = useEventLog();
  const setTab = useUiStore((s) => s.setMobileTab);
  const setSheetTab = useUiStore((s) => s.setSheetTab);
  const unspent = data?.character.unspent_points ?? 0;
  if (unspent < 1) return null;
  const gained = [...log].reverse().find((e) => e.kind === 'stat_points_gained');
  const jump =
    gained?.kind === 'stat_points_gained'
      ? levelJumpText(gained.payload.from_level, gained.payload.to_level)
      : null;
  return (
    <div
      role="status"
      className={`flex shrink-0 items-center gap-2 border-b border-amber-300/40 bg-amber-950/30 px-3 py-1 text-sm ${className ?? ''}`}
    >
      <span className="min-w-0 flex-1">
        <span className="font-semibold text-amber-200">스탯 포인트 {formatCount(unspent)}개</span>
        {jump && <span className="text-neutral-300"> · {jump}</span>}
      </span>
      <button
        type="button"
        onClick={() => {
          setSheetTab('stats');
          setTab('character');
        }}
        className="min-h-11 shrink-0 rounded border border-amber-300/70 px-3 font-semibold hover:bg-neutral-800"
      >
        능력 화면
      </button>
    </div>
  );
}
