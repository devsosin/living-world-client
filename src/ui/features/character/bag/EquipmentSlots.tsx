import { equippedEntries, itemById } from '@/domain/bagView';
import type { Character } from '@/domain/character';
import type { Catalog, EquipSlot } from '@/domain/items';
import { slotLabel } from '@/domain/labels';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { ItemIcon } from '@/ui/common/ItemIcon';

interface Props {
  character: Character;
  catalog: Catalog | undefined;
  selected: EquipSlot | null;
  onPick(slot: EquipSlot): void;
}

/** The four fixed slots (weapon, armor, 2 accessories). An empty slot shows its name only. */
export function EquipmentSlots({ character, catalog, selected, onPick }: Props) {
  return (
    <ul aria-label="장비 칸" className="grid grid-cols-2 gap-2">
      {equippedEntries(character).map(({ slot, item }) => {
        const def = itemById(catalog, item);
        return (
          <li key={slot}>
            <button
              type="button"
              disabled={!item}
              aria-pressed={selected === slot}
              onClick={() => onPick(slot)}
              className={`flex min-h-11 w-full flex-col items-start rounded border px-2 py-1 text-left text-sm disabled:opacity-60 ${selected === slot ? 'border-amber-300' : 'border-neutral-600'}`}
            >
              <span className="text-xs text-neutral-400">{slotLabel(slot)}</span>
              <span className="flex items-center gap-1">
                {item ? (
                  <>
                    <ItemIcon def={def} />
                    {def?.name ?? '알 수 없는 아이템'}
                  </>
                ) : (
                  <>
                    <AtlasIcon
                      group="ui"
                      name={`slot_${slot.startsWith('accessory') ? 'accessory' : slot}`}
                      className="opacity-40"
                      fallback={null}
                    />
                    <span className="whitespace-nowrap text-neutral-500">비어 있음</span>
                  </>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
