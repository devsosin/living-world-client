import type { BagCell } from '@/domain/bagView';
import { itemById } from '@/domain/bagView';
import type { Catalog } from '@/domain/items';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { useItemHint } from '@/ui/common/ItemHint';

interface Props {
  cells: (BagCell | null)[];
  catalog: Catalog | undefined;
  selected: number | null;
  onPick(item: string, index: number): void;
}

function Cell({
  cell,
  index,
  catalog,
  selected,
  onPick,
}: { cell: BagCell; index: number } & Omit<Props, 'cells'>) {
  const def = itemById(catalog, cell.item);
  const { bind, card } = useItemHint({ def, count: cell.count });
  return (
    <>
      <button
        type="button"
        {...bind}
        aria-pressed={selected === index}
        aria-label={`${def?.name ?? '알 수 없는 아이템'}${cell.count > 1 ? ` ${cell.count}개` : ''}`}
        onClick={() => onPick(cell.item, index)}
        className={`relative flex aspect-square min-h-11 w-full items-center justify-center rounded border bg-neutral-800 text-lg select-none [-webkit-touch-callout:none] ${selected === index ? 'border-amber-300' : 'border-neutral-600'}`}
      >
        <ItemIcon def={def} />
        {cell.count > 1 && (
          <span className="absolute right-0.5 bottom-0 text-[10px] tabular-nums">{cell.count}</span>
        )}
      </button>
      {card}
    </>
  );
}

/** Fixed-size grid: every slot is drawn, empty ones as dim squares (design/20: 24 slots). */
export function BagGrid({ cells, catalog, selected, onPick }: Props) {
  return (
    <ul aria-label="가방 칸" className="grid grid-cols-6 gap-1">
      {cells.map((cell, i) => (
        <li key={i}>
          {cell ? (
            <Cell cell={cell} index={i} catalog={catalog} selected={selected} onPick={onPick} />
          ) : (
            <div
              aria-hidden="true"
              className="aspect-square min-h-11 w-full rounded border border-neutral-800 bg-neutral-900"
            />
          )}
        </li>
      ))}
    </ul>
  );
}
