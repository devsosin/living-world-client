import { useId, useState, type SubmitEvent } from 'react';
import { AdminSection } from './AdminSection';
import { useAdminMutation } from '@/ui/hooks/useAdmin';

/** Cancels a not-yet-confirmed scheduled event or AI proposal by id. Confirmed results never change. */
export function CancelEventSection() {
  const cancel = useAdminMutation((admin, id: number) => admin.cancelEvent(id));
  const [value, setValue] = useState('');
  const inputId = useId();
  const id = Number(value);
  const valid = Number.isInteger(id) && id > 0;

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (valid && !cancel.isPending) cancel.mutate(id, { onSuccess: () => setValue('') });
  }

  return (
    <AdminSection title="사건 취소" hint="아직 확정되지 않은 예약 사건·AI 제안만 취소된다.">
      <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={inputId} className="text-xs text-neutral-300">
            사건 번호
          </label>
          <input
            id={inputId}
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-11 w-32 rounded border border-neutral-600 bg-neutral-900 px-3"
          />
        </div>
        <button
          type="submit"
          disabled={!valid || cancel.isPending}
          className="min-h-11 rounded bg-neutral-700 px-4 font-semibold disabled:opacity-50"
        >
          취소
        </button>
      </form>
      {cancel.isSuccess ? (
        <p role="status" className="text-sm">
          취소 요청을 처리했다. 감사 로그에 남는다.
        </p>
      ) : null}
      {cancel.isError ? (
        <p role="alert" className="text-sm text-red-300">
          취소하지 못했다.
        </p>
      ) : null}
    </AdminSection>
  );
}
