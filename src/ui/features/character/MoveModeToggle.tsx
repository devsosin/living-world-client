import {
  MOVE_MODE_LABELS,
  RUN_TRACE_HINT,
  modeSwitchText,
  moveModeToggle,
  movementMode,
} from '@/domain/moveMode';
import type { WorldSnapshot } from '@/domain/snapshot';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { CancelMoveButton } from './CancelMoveButton';

/**
 * Current travel mode of a move in progress, the walk/run toggle and [이동 취소] (CLT-99, D-058: only here). Only shown while moving;
 * the button exists only while the server offers `set_move_mode`, and the mode on screen changes
 * only when the next snapshot confirms it (no optimistic switch).
 */
export function MoveModeToggle({
  snapshot,
  className = '',
}: {
  snapshot: WorldSnapshot;
  className?: string;
}) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const { movement } = snapshot;
  if (!movement) return null;
  const mode = movementMode(movement);
  const toggle = moveModeToggle(snapshot);
  const switchText = modeSwitchText(movement);
  return (
    <div
      aria-label="이동 수단"
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-xs ${className}`}
    >
      <span
        className={`rounded px-1.5 py-0.5 font-semibold ${mode === 'run' ? 'bg-amber-700 text-white' : 'bg-neutral-700 text-neutral-200'}`}
      >
        {MOVE_MODE_LABELS[mode]} 중
      </span>
      {toggle && (
        <button
          type="button"
          disabled={pending}
          onClick={() => submit({ action_id: 'set_move_mode', mode: toggle.next })}
          className="min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50"
        >
          {toggle.label}
        </button>
      )}
      {snapshot.available_actions.includes('cancel_move') && (
        <CancelMoveButton
          disabled={pending}
          onCancel={() => submit({ action_id: 'cancel_move' })}
        />
      )}
      {mode === 'run' && <span className="text-amber-200">{RUN_TRACE_HINT}</span>}
      {switchText && <span className="basis-full text-neutral-300">{switchText}</span>}
      {rejection && (
        <span role="alert" className="basis-full text-red-400">
          {rejection}
        </span>
      )}
    </div>
  );
}
