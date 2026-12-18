import { AdminSection, LoadFailed } from './AdminSection';
import { useAdminMutation, useAdminQuery } from '@/ui/hooks/useAdmin';

/** World pause (design/16): clock, scheduler and AI calls stop; battles in progress finish. */
export function PauseSection() {
  const world = useAdminQuery(['world'], (admin) => admin.getWorld());
  const toggle = useAdminMutation((admin, pause: boolean) =>
    pause ? admin.pauseWorld() : admin.resumeWorld(),
  );
  const paused = world.data?.paused;
  return (
    <AdminSection
      title="세계 일시정지"
      hint="시계·스케줄러·AI 호출을 멈춘다. 새 행동은 WORLD_PAUSED 로 거부된다."
    >
      {world.isError ? <LoadFailed /> : null}
      {paused === undefined ? null : (
        <div className="flex items-center gap-3">
          <p className="text-sm" role="status">
            {paused ? '멈춰 있다' : '진행 중'}
          </p>
          <button
            type="button"
            disabled={toggle.isPending}
            onClick={() => toggle.mutate(!paused)}
            className="min-h-11 rounded bg-neutral-700 px-4 font-semibold disabled:opacity-50"
          >
            {paused ? '재개' : '일시정지'}
          </button>
        </div>
      )}
      {toggle.isError ? (
        <p role="alert" className="text-sm text-red-300">
          처리하지 못했다. 상태를 다시 확인한다.
        </p>
      ) : null}
    </AdminSection>
  );
}
