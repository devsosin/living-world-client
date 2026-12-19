import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { WORLD_PAUSED_TEXT } from '@/application/worldPause';
import { worldPauseStore } from '@/state/worldPauseStore';
import { NoticeStrip } from '@/ui/common/NoticeStrip';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import { useWorldPaused } from '@/ui/hooks/useWorldPaused';

/** Re-enable after this long without a click: the next refused action puts the notice back. */
const RECHECK_MS = 30_000;

/**
 * Strip above the game while the operator has paused the world. Actions are disabled meanwhile
 * (reading still works). 다시 확인 enables them again; the server's next answer decides.
 */
export function WorldPausedNotice() {
  const paused = useWorldPaused();
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!paused) return;
    const id = setTimeout(() => worldPauseStore.getState().setPaused(false), RECHECK_MS);
    return () => clearTimeout(id);
  }, [paused]);
  if (!paused) return null;
  return (
    <NoticeStrip tone="amber" role="status" className="justify-between">
      <span>{WORLD_PAUSED_TEXT}</span>
      <button
        type="button"
        onClick={() => {
          worldPauseStore.getState().setPaused(false);
          // The snapshot is what says whether the clock runs again.
          void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
        }}
        className="min-h-11 shrink-0 rounded border border-amber-300/60 px-3 text-xs"
      >
        다시 확인
      </button>
    </NoticeStrip>
  );
}
