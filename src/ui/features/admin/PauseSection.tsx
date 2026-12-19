import { useId, useState } from 'react';
import { REASON_MAX } from '@/domain/admin';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useAdminMutation, useAdminQuery } from '@/ui/hooks/useAdmin';
import { AdminSection, LoadFailed } from './AdminSection';
import { opsErrorText } from './opsErrors';
import { Time } from './Time';

const ERRORS = {
  already_paused: '이미 멈춰 있다. 상태를 다시 읽었다.',
  not_paused: '이미 진행 중이다. 상태를 다시 읽었다.',
  bad_reason: `사유는 ${REASON_MAX}자까지다.`,
};

/**
 * World pause (design/16): the clock stops and new actions and chat answer `WORLD_PAUSED`; a battle in
 * progress runs to its end and reads still work. Resume continues from the frozen game time, no catch-up.
 */
export function PauseSection() {
  const world = useAdminQuery(['world'], (admin) => admin.getWorld());
  const toggle = useAdminMutation(
    (admin, change: { pause: boolean; reason: string }) =>
      change.pause ? admin.pauseWorld(change.reason) : admin.resumeWorld(change.reason),
    ['world', 'audit'],
  );
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  const reasonId = useId();
  const paused = world.data?.paused;
  const run = (pause: boolean) =>
    toggle.mutate(
      { pause, reason },
      {
        onSuccess: () => setReason(''),
        onSettled: () => setAsking(false),
      },
    );
  return (
    <AdminSection
      title="세계 일시정지"
      hint="시계가 멈추고 새 행동·채팅은 WORLD_PAUSED 로 거부된다. 진행 중인 전투는 끝까지 간다."
    >
      {world.isError ? <LoadFailed /> : null}
      {paused === undefined || world.data === undefined ? null : (
        <>
          <p className="text-sm" role="status">
            {paused ? '멈춰 있다' : '진행 중'}
            {world.data.changed_at_ms !== null ? (
              <>
                {' · '}
                <Time iso={new Date(world.data.changed_at_ms).toISOString()} />
              </>
            ) : null}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex min-w-48 flex-1 flex-col gap-1">
              <label htmlFor={reasonId} className="text-xs text-neutral-300">
                사유 (선택)
              </label>
              <input
                id={reasonId}
                value={reason}
                maxLength={REASON_MAX}
                onChange={(e) => setReason(e.target.value)}
                className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3 text-sm"
              />
            </div>
            {paused ? (
              <button
                type="button"
                disabled={toggle.isPending}
                onClick={() => run(false)}
                className="min-h-11 w-28 rounded bg-neutral-700 px-4 font-semibold disabled:opacity-50"
              >
                재개
              </button>
            ) : (
              <ConfirmToggle
                label="일시정지"
                confirmLabel="정지 확인"
                asking={asking}
                disabled={toggle.isPending}
                onAsk={() => setAsking(true)}
                onCancel={() => setAsking(false)}
                onConfirm={() => run(true)}
                className="w-36"
              />
            )}
          </div>
        </>
      )}
      {toggle.isError ? (
        <p role="alert" className="text-sm text-red-300">
          {opsErrorText(toggle.error, ERRORS)}
        </p>
      ) : null}
    </AdminSection>
  );
}
