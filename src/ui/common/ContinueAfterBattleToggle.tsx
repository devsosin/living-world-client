import { useId } from 'react';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * "전투 후 계속 이동": whether the server carries on with the move after a won battle (default on).
 * It is a choice sent with the next move, not game state, so it lives in the UI store.
 */
export function ContinueAfterBattleToggle({ disabled }: { disabled?: boolean }) {
  const id = useId();
  const on = useUiStore((s) => s.continueAfterBattle);
  const set = useUiStore((s) => s.setContinueAfterBattle);
  return (
    <label
      htmlFor={id}
      className="flex min-h-11 items-center gap-2 text-sm text-neutral-200 select-none"
    >
      <input
        id={id}
        type="checkbox"
        checked={on}
        disabled={disabled}
        onChange={(e) => set(e.target.checked)}
        className="size-5 accent-amber-400"
      />
      전투 후 계속 이동
    </label>
  );
}
