import { useId, useState, type SubmitEvent } from 'react';
import { REASON_MAX } from '@/domain/admin';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useAdminMutation } from '@/ui/hooks/useAdmin';
import { AdminSection } from './AdminSection';
import { opsErrorText } from './opsErrors';

const ERRORS = {
  not_found: '그런 사건이 없다.',
  already_ended: '이미 끝난 사건이라 취소할 수 없다.',
  bad_reason: `사유는 ${REASON_MAX}자까지다.`,
};

const STATE_LABEL = { proposed: '제안 중', active: '진행 중' } as const;

/** Cancels a proposed or active world event with no result (no rewards, damage or control change). */
export function CancelEventSection() {
  const cancel = useAdminMutation(
    (admin, c: { id: number; reason: string }) => admin.cancelEvent(c.id, c.reason),
    ['audit', 'logs'],
  );
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  const inputId = useId();
  const reasonId = useId();
  const id = Number(value);
  const valid = Number.isInteger(id) && id > 0;

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (valid) setAsking(true);
  }

  return (
    <AdminSection
      title="사건 취소"
      hint="제안 중이거나 진행 중인 세계 사건을 결과 없이 취소한다. 확정된 결과는 바뀌지 않는다."
    >
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-xs text-neutral-300">
            사건 번호
          </label>
          <input
            id={inputId}
            inputMode="numeric"
            value={value}
            disabled={asking}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-11 w-28 rounded border border-neutral-600 bg-neutral-900 px-3"
          />
        </div>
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
        <ConfirmToggle
          label="사건 취소"
          confirmLabel="취소 확인"
          asking={asking}
          disabled={!valid || cancel.isPending}
          onAsk={() => setAsking(true)}
          onCancel={() => setAsking(false)}
          onConfirm={() =>
            cancel.mutate(
              { id, reason },
              {
                onSuccess: () => {
                  setValue('');
                  setReason('');
                },
                onSettled: () => setAsking(false),
              },
            )
          }
          className="w-36"
        />
      </form>
      {cancel.isSuccess ? (
        <p role="status" className="text-sm">
          사건 {cancel.data.event_id}을 취소했다 ({STATE_LABEL[cancel.data.previous_state]}에서).
          감사 로그에 남는다.
        </p>
      ) : null}
      {cancel.isError ? (
        <p role="alert" className="text-sm text-red-300">
          {opsErrorText(cancel.error, ERRORS)}
        </p>
      ) : null}
    </AdminSection>
  );
}
