import type { Unit } from '@/domain/army';

interface Props {
  incoming: Unit;
  army: Unit[];
  disabled: boolean;
  onPick(armyUnitId: string): void;
  onClose(): void;
}

/** Second step of a replace: which army unit makes room. Picking one sends the action. */
export function ReplacePicker({ incoming, army, disabled, onPick, onClose }: Props) {
  return (
    <div
      role="group"
      aria-label={`${incoming.name} 교체 대상`}
      className="flex flex-wrap items-center gap-2"
    >
      <span className="text-neutral-300">누구를 방생하고 {incoming.name}을(를) 넣을까요?</span>
      {army.map((u) => (
        <button
          key={u.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(String(u.id))}
          className="min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-700 disabled:opacity-50"
        >
          {u.name} (HP {u.hp}/{u.stats.max_hp}) 방생
        </button>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="min-h-11 rounded px-3 text-neutral-400 hover:bg-neutral-800"
      >
        취소
      </button>
    </div>
  );
}
