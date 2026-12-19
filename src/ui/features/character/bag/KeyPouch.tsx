import type { KeyItemRow } from '@/domain/keyPouch';
import { ItemIcon } from '@/ui/common/ItemIcon';

interface Props {
  rows: readonly KeyItemRow[];
  selected: string | null;
  onPick(item: string): void;
}

/** 열쇠 주머니 (D-208): quest items as a plain list (no slot numbers, no capacity); detail opens in the bag's `ItemDetail`. */
export function KeyPouch({ rows, selected, onPick }: Props) {
  if (rows.length === 0) {
    return <p className="py-6 text-center text-sm text-neutral-400">열쇠 주머니가 비어 있다.</p>;
  }
  return (
    <ul aria-label="열쇠 주머니" className="flex flex-col gap-1">
      {rows.map(({ item, count, def, quest }) => (
        <li key={item}>
          <button
            type="button"
            aria-pressed={selected === item}
            aria-label={`${def?.name ?? '알 수 없는 아이템'}${count > 1 ? ` ${count}개` : ''}, 의뢰: ${quest}`}
            onClick={() => onPick(item)}
            className={`flex min-h-11 w-full items-center gap-2 rounded border bg-neutral-800 px-2 text-left ${selected === item ? 'border-amber-300' : 'border-neutral-600'}`}
          >
            <ItemIcon def={def} className="scale-125" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm">{def?.name ?? '알 수 없는 아이템'}</span>
              <span className="truncate text-xs text-neutral-400">의뢰: {quest}</span>
            </span>
            {count > 1 && <span className="text-sm tabular-nums">×{count}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}
