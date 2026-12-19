/**
 * Cancels the move in progress with one tap (one per viewport: the status bar on a phone, the travel scene bar on desktop). The move itself stops only when the server confirms.
 */
export function CancelMoveButton({
  disabled,
  onCancel,
  compact = false,
  className = '',
}: {
  disabled: boolean;
  onCancel(): void;
  /** Inside a thin bar: the 44 px target overlaps the bar's padding instead of growing it. */
  compact?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onCancel}
      className={`min-h-11 shrink-0 ${compact ? '-my-2' : ''} ${className} rounded border border-red-400 bg-red-900/40 px-3 text-sm font-semibold text-red-100 hover:bg-red-900/70 disabled:opacity-50`}
    >
      이동 취소
    </button>
  );
}
