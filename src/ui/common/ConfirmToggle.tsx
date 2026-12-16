const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Inline confirm: the normal button, or 취소 + 확인 in the same cell. The cell keeps one width and
 * height in both states so the row does not jump. Used for selling (shop) and dismissing (army).
 */
export function ConfirmToggle(props: {
  label: string;
  confirmLabel: string;
  asking: boolean;
  disabled: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  className: string;
}) {
  const { label, confirmLabel, asking, disabled, className } = props;
  return (
    <div className={`flex shrink-0 gap-1 ${className}`}>
      {asking ? (
        <>
          <button
            type="button"
            onClick={props.onCancel}
            className={`${btn} shrink-0 px-2 text-xs whitespace-nowrap`}
          >
            취소
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={props.onConfirm}
            className={`${btn} min-w-0 flex-1 border-amber-300 px-1 text-xs whitespace-nowrap text-amber-200`}
          >
            {confirmLabel}
          </button>
        </>
      ) : (
        <button type="button" disabled={disabled} onClick={props.onAsk} className={`${btn} w-full`}>
          {label}
        </button>
      )}
    </div>
  );
}
