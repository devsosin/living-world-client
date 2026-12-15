import { useEffect, useState } from 'react';

/** How long the "정말 취소?" state waits for the second tap. */
export const CANCEL_CONFIRM_MS = 3000;

/**
 * Cancels the move in progress (D-058: the status bar's move line is its only home). The first tap
 * turns the button into "정말 취소?"; a second tap within 3 s sends, otherwise it reverts.
 * The move itself stops only when the server confirms.
 */
export function CancelMoveButton({ disabled, onCancel }: { disabled: boolean; onCancel(): void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), CANCEL_CONFIRM_MS);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (!armed) {
          setArmed(true);
          return;
        }
        setArmed(false);
        onCancel();
      }}
      className={`min-h-11 rounded border px-3 text-sm disabled:opacity-50 ${armed ? 'border-red-400 bg-red-900/40 text-red-200' : 'border-neutral-500 hover:bg-neutral-700'}`}
    >
      {armed ? '정말 취소?' : '이동 취소'}
    </button>
  );
}
