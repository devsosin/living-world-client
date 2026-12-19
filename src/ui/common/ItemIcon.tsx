import type { ItemDef } from '@/domain/items';
import { AtlasIcon } from '@/ui/common/AtlasIcon';

/**
 * Item icon: the atlas frame (`icons.items.frames[id]`), else the generic frame of its category, else a
 * plain glyph per category (design/25 fallback) while an asset is missing.
 */
const GLYPH: Record<string, string> = {
  weapon_sword: '⚔',
  weapon_staff: '✦',
  weapon_dagger: '†',
  weapon_bow: '➶',
  armor: '▣',
  accessory: '◎',
  consumable: '✚',
  material: '◆',
  quest: '⚷',
};

function itemGlyphKey(def: ItemDef | undefined): string {
  if (!def) return 'material';
  if (def.kind === 'equipment') {
    if (def.slot === 'weapon') return `weapon_${def.weapon_type ?? 'sword'}`;
    return def.slot === 'armor' ? 'armor' : 'accessory';
  }
  return def.kind;
}

export function ItemIcon({ def, className }: { def: ItemDef | undefined; className?: string }) {
  const glyph = GLYPH[itemGlyphKey(def)] ?? '◆';
  const fallback = (
    <span
      aria-hidden="true"
      className={`inline-block w-5 text-center leading-none ${className ?? ''}`}
    >
      {glyph}
    </span>
  );
  // Atlas frame by item id; when there is none, the per-category generic frame, then the glyph (design/25).
  const generic = def
    ? `item_generic_${def.kind === 'equipment' ? (def.slot === 'weapon' ? 'weapon' : def.slot === 'armor' ? 'armor' : 'accessory') : def.kind}`
    : undefined;
  return (
    <AtlasIcon
      group="items"
      name={def?.id}
      className={className}
      fallback={
        <AtlasIcon group="items" name={generic} className={className} fallback={fallback} />
      }
    />
  );
}
